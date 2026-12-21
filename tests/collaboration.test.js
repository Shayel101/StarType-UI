import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { PGlite } from "@electric-sql/pglite";
import { demoData, demoCollection, demoEvidence } from "../src/science.js";
import { encodeSnapshot, validateSnapshot } from "../src/project-state.js";
import { importFile } from "../src/files.js";

test("three scientific demos have distinct signals and evidence semantics", () => {
  const demos = demoCollection();
  assert.deepEqual(
    demos.map((d) => d.demoType),
    ["PMS", "EB", "EB-PMS"],
  );
  assert.equal(new Set(demos.map((d) => d.id)).size, 3);
  assert.equal(demoEvidence(demos[0]).morphology, "Not applicable");
  assert.equal(demoEvidence(demos[1]).youth, "Not assessed");
  assert.equal(demoEvidence(demos[2]).youth, "0.91");
  assert.notDeepEqual(demos[0].points, demos[1].points);
  const snapshot = encodeSnapshot(demos, {});
  assert.deepEqual(validateSnapshot(snapshot), snapshot);
  assert.equal(validateSnapshot(snapshot).datasets.length, 3);
  assert.throws(
    () => validateSnapshot({ ...snapshot, datasets: [demos[0], demos[0]] }),
    /duplicate/,
  );
});
test("full project drafts restore all datasets and reviews with fresh identifiers", async () => {
  const demos = demoCollection();
  const snapshot = encodeSnapshot(demos, {
    [demos[0].id]: {
      status: "Keep",
      text: "Independent youth evidence required.",
    },
  });
  const restored = await importFile(
    new File([JSON.stringify(snapshot)], "project.json"),
  );
  assert.equal(restored.length, 3);
  assert.equal(restored[0].review.text, "Independent youth evidence required.");
  assert.equal(restored[0].demoType, "PMS");
  assert.notEqual(restored[0].id, demos[0].id);
});

test("collaboration database enforces membership, invitations and conflict protection", async () => {
  const db = new PGlite();
  try {
    await db.exec(`create role anon; create role authenticated; create schema auth;
 create table auth.users(id uuid primary key,email text);
 create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
 grant usage on schema auth to authenticated,anon;grant execute on function auth.uid() to authenticated,anon;
 insert into auth.users values ('00000000-0000-0000-0000-000000000001','owner@example.test'),('00000000-0000-0000-0000-000000000002','editor@example.test'),('00000000-0000-0000-0000-000000000003','viewer@example.test'),('00000000-0000-0000-0000-000000000004','outsider@example.test');`);
    const sql = await readFile(
      new URL("../supabase/collaboration.sql", import.meta.url),
      "utf8",
    );
    await db.exec(sql);
    await db.exec(sql);
    const as = async (n) => {
      await db.exec("reset role");
      await db.query("select set_config('request.jwt.claim.sub',$1,false)", [
        "00000000-0000-0000-0000-" + String(n).padStart(12, "0"),
      ]);
      await db.exec("set role authenticated");
    };
    const snapshot = encodeSnapshot([demoData()], {});
    await as(1);
    const id = (
      await db.query("select public.startype_create($1,$2::jsonb) id", [
        "Team test",
        JSON.stringify(snapshot),
      ])
    ).rows[0].id;
    assert.equal(
      (await db.query("select * from public.startype_projects")).rows.length,
      1,
    );
    const token = (
      await db.query("select public.startype_invite($1,'editor') token", [id])
    ).rows[0].token;
    await as(4);
    assert.equal(
      (await db.query("select * from public.startype_projects")).rows.length,
      0,
    );
    assert.equal(
      (await db.query("select * from public.startype_documents")).rows.length,
      0,
    );
    await assert.rejects(
      db.query("select public.startype_save($1,1,$2::jsonb)", [
        id,
        JSON.stringify(snapshot),
      ]),
      /Editor access/,
    );
    await assert.rejects(
      db.query(
        "insert into public.startype_members values($1,auth.uid(),'owner','intruder')",
        [id],
      ),
      /permission denied/,
    );
    await as(2);
    assert.equal(
      (await db.query("select public.startype_join($1) id", [token])).rows[0]
        .id,
      id,
    );
    await assert.rejects(
      db.query("select public.startype_join($1)", [token]),
      /already used/,
    );
    assert.equal(
      (
        await db.query("select public.startype_save($1,1,$2::jsonb) rev", [
          id,
          JSON.stringify(snapshot),
        ])
      ).rows[0].rev,
      2,
    );
    await as(1);
    await assert.rejects(
      db.query("select public.startype_save($1,1,$2::jsonb)", [
        id,
        JSON.stringify(snapshot),
      ]),
      /REVISION_CONFLICT/,
    );
    const submit=()=>db.query("select public.startype_review($1,$2,'PMS','Phase','Requires follow-up',2)",[id,snapshot.datasets[0].id])
    const visible=async()=> (await db.query('select * from public.startype_review_list($1)',[id])).rows.length
    await submit()
    await as(2)
    assert.equal(await visible(),0)
    await assert.rejects(db.query('select * from public.startype_reviews'),/permission denied/)
    await submit()
    assert.equal(await visible(),2)
    await as(4)
    assert.equal(await visible(),0)
    await assert.rejects(submit(),/Editor access/)
    await as(1)
    const viewToken = (
      await db.query("select public.startype_invite($1,'viewer') token", [id])
    ).rows[0].token;
    await as(3);
    await db.query("select public.startype_join($1)", [viewToken]);
    await assert.rejects(submit(),/Editor access/)
    assert.equal(
      (await db.query("select * from public.startype_documents")).rows.length,
      1,
    );
    await assert.rejects(
      db.query("select public.startype_save($1,2,$2::jsonb)", [
        id,
        JSON.stringify(snapshot),
      ]),
      /Editor access/,
    );
    await assert.rejects(
      db.query("select public.startype_invite($1,'editor')", [id]),
      /Owner access/,
    );
    await assert.rejects(
      db.query("select * from public.startype_invites"),
      /permission denied/,
    );
    await as(1);
    const revoked = (
      await db.query("select public.startype_invite($1,'editor') token", [id])
    ).rows[0].token;
    await db.query("select public.startype_revoke_invites($1)", [id]);
    await as(4);
    await assert.rejects(
      db.query("select public.startype_join($1)", [revoked]),
      /revoked/,
    );
    await as(1);
    await db.query("select public.startype_remove_member($1,$2)", [
      id,
      "00000000-0000-0000-0000-000000000002",
    ]);
    await as(2);
    assert.equal(
      (await db.query("select * from public.startype_projects")).rows.length,
      0,
    );
    await db.exec("reset role;set role anon;");
    await assert.rejects(
      db.query("select public.startype_join($1)", [token]),
      /permission denied/,
    );
  } finally {
    await db.close();
  }
});
