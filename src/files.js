import { aliases, cleanRows } from "./dataset-validation.js";
import { validateSnapshot } from "./project-state.js";
export { cleanRows } from "./dataset-validation.js";
import { unzip } from "fflate";
const LIMIT = 20 * 1024 * 1024;
const formats = /\.(csv|tsv|txt|json|fits|fit|fts)$/i;
function splitRow(line, delimiter) {
  const cells = [];
  let cell = "",
    quoted = false;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') {
      if (quoted && line[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = !quoted;
    } else if (line[i] === delimiter && !quoted) {
      cells.push(cell.trim());
      cell = "";
    } else cell += line[i];
  }
  cells.push(cell.trim());
  return cells;
}
function table(text) {
  const lines = text
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .filter((l) => l.trim() && !l.trim().startsWith("#"));
  if (lines.length < 2)
    throw new Error("A header and at least one data row are required.");
  const delimiter = lines[0].includes("\t")
    ? "\t"
    : lines[0].includes(";")
      ? ";"
      : ",";
  const headers = splitRow(lines.shift(), delimiter).map((v) =>
    v.toLowerCase(),
  );
  return lines.map((line) =>
    Object.fromEntries(
      splitRow(line, delimiter).map((v, i) => [headers[i], v]),
    ),
  );
}
function scalar(card) {
  const raw = card.slice(10);
  if (raw.trim().startsWith("'")) {
    const m = raw.match(/^\s*'((?:[^']|'')*)'/);
    return m ? m[1].replaceAll("''", "'").trim() : "";
  }
  const val = raw.split("/")[0].trim();
  if (val === "T") return true;
  if (val === "F") return false;
  const n = Number(val.replace("D", "E"));
  return Number.isFinite(n) ? n : val;
}
export function fitsRows(buffer) {
  const bytes = new Uint8Array(buffer),
    view = new DataView(buffer);
  let offset = 0;
  while (offset + 80 <= bytes.length) {
    const h = {};
    let pos = offset,
      ended = false;
    while (pos + 80 <= bytes.length) {
      const card = new TextDecoder("ascii").decode(
        bytes.subarray(pos, pos + 80),
      );
      pos += 80;
      const key = card.slice(0, 8).trim();
      if (key === "END") {
        ended = true;
        break;
      }
      if (card[8] === "=") h[key] = scalar(card);
    }
    if (!ended) throw new Error("FITS header is incomplete.");
    const start = offset + Math.ceil((pos - offset) / 2880) * 2880;
    let size = 0;
    if (h.XTENSION === "BINTABLE") {
      size = Number(h.NAXIS1) * Number(h.NAXIS2) + Number(h.PCOUNT || 0);
      if (
        !Number.isSafeInteger(size) ||
        size < 0 ||
        start + size > bytes.length
      )
        throw new Error("FITS table extends beyond the file.");
      const columns = [];
      let columnOffset = 0;
      for (let j = 1; j <= h.TFIELDS; j++) {
        const m = String(h["TFORM" + j]).match(/^(\d*)([LXBIJKAEDCMPQ])/);
        if (!m) throw new Error("Unsupported FITS column encoding.");
        const count = Number(m[1] || 1),
          type = m[2],
          width = {
            L: 1,
            X: 0,
            B: 1,
            I: 2,
            J: 4,
            K: 8,
            A: 1,
            E: 4,
            D: 8,
            C: 8,
            M: 16,
            P: 8,
            Q: 16,
          }[type];
        columns.push({
          name: String(h["TTYPE" + j] || "").toLowerCase(),
          offset: columnOffset,
          count,
          type,
          scale: Number(h["TSCAL" + j] ?? 1),
          zero: Number(h["TZERO" + j] ?? 0),
          nullValue: h["TNULL" + j],
        });
        columnOffset += type === "X" ? Math.ceil(count / 8) : count * width;
      }
      if (columnOffset > h.NAXIS1) throw new Error("Invalid FITS row width.");
      if (
        columns.some((c) => aliases.time.includes(c.name)) &&
        columns.some((c) => aliases.flux.includes(c.name))
      ) {
        const rows = [];
        if (h.NAXIS2 > 100000)
          throw new Error("FITS table exceeds 100,000 rows.");
        for (let i = 0; i < h.NAXIS2; i++) {
          const row = {};
          for (const c of columns) {
            if (c.count !== 1) continue;
            const at = start + i * h.NAXIS1 + c.offset;
            let v;
            switch (c.type) {
              case "D":
                v = view.getFloat64(at);
                break;
              case "E":
                v = view.getFloat32(at);
                break;
              case "J":
                v = view.getInt32(at);
                break;
              case "I":
                v = view.getInt16(at);
                break;
              case "B":
                v = view.getUint8(at);
                break;
              case "K":
                if(c.name==='source_id'&&c.scale===1&&c.zero===0){row[c.name]=String(view.getBigInt64(at));continue}
                v = Number(view.getBigInt64(at));
                break;
              default:
                continue;
            }
            row[c.name] = v === c.nullValue ? NaN : v * c.scale + c.zero;
          }
          rows.push(row);
        }
        return rows;
      }
    } else {
      let count = h.NAXIS ? 1 : 0;
      for (let j = 1; j <= Number(h.NAXIS || 0); j++)
        count *= Number(h["NAXIS" + j]);
      size =
        ((count + Number(h.PCOUNT || 0)) *
          Number(h.GCOUNT || 1) *
          Math.abs(Number(h.BITPIX || 8))) /
        8;
    }
    if (!Number.isSafeInteger(size) || size < 0)
      throw new Error("Invalid FITS data size.");
    offset = start + Math.ceil(size / 2880) * 2880;
  }
  throw new Error(
    "No scalar TIME and FLUX columns found. Image cubes and vector light curves need conversion to a time-series table.",
  );
}
async function decode(name, buffer) {
  const rows = /\.(fits|fit|fts)$/i.test(name)
    ? fitsRows(buffer)
    : /\.json$/i.test(name)
      ? JSON.parse(new TextDecoder().decode(buffer))
      : table(new TextDecoder().decode(buffer));
  const dataset = cleanRows(Array.isArray(rows) ? rows : rows.points, name);
  if (rows.schema === "startype-research-bundle/1") {
    if (rows.sha256) {
      const { sha256, ...payload } = rows;
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(JSON.stringify(payload)),
      );
      const actual = Array.from(new Uint8Array(digest), (b) =>
        b.toString(16).padStart(2, "0"),
      ).join("");
      if (actual !== sha256)
        throw new Error("Research bundle checksum does not match.");
    }
    dataset.name = String(rows.name || name);
    dataset.demo = rows.demo === true;
    dataset.demoType = ["PMS", "EB", "EB-PMS"].includes(rows.demoType)
      ? rows.demoType
      : "EB";
    dataset.source = String(rows.source || name);
    dataset.identity=String(rows.identity||'').slice(0,120)
    dataset.hasFlags=rows.hasFlags===true||dataset.points.some(p=>p.quality!==0)
    if(rows.decisions)dataset.decisions=validateSnapshot({schema:'startype-project/1',reviews:{},datasets:[{...dataset,decisions:rows.decisions}]}).datasets[0].decisions
    if(rows.spatial?.target&&Array.isArray(rows.spatial.neighbors))dataset.spatial=rows.spatial
    if (Number.isFinite(rows.period) && rows.period > 0)
      dataset.period = rows.period;
    if (Number.isFinite(rows.epoch)) dataset.epoch = rows.epoch;
    if (
      rows.review &&
      ["Pending", "Keep", "Reject", "Defer"].includes(rows.review.status)
    )
      dataset.review = {
        status: rows.review.status,
        text: String(rows.review.text || "").slice(0, 5000),
        updated: rows.review.updated,
      };
  }
  return dataset;
}
export async function importFile(file) {
  if (file.size > LIMIT)
    throw new Error("Each uploaded file must be 20 MB or smaller.");
  const buffer = await file.arrayBuffer();
  if (/\.json$/i.test(file.name)) {
    const document = JSON.parse(new TextDecoder().decode(buffer));
    if (document?.schema === "startype-project/1") {
      const snapshot = validateSnapshot(document);
      return snapshot.datasets.map((d) => ({
        ...d,
        id: crypto.randomUUID(),
        review: snapshot.reviews[d.id],
      }));
    }
  }
  if (/\.zip$/i.test(file.name)) {
    let total = 0,
      count = 0,
      oversized = false;
    const entries = await new Promise((resolve, reject) =>
      unzip(
        new Uint8Array(buffer),
        {
          filter: (item) => {
            if (!formats.test(item.name)) return false;
            total += item.originalSize;
            count++;
            if (item.originalSize > LIMIT) {
              oversized = true;
              return false;
            }
            if (total > 50 * 1024 * 1024 || count > 25) return false;
            return true;
          },
        },
        (err, result) => {
          if (err) reject(err);
          else if (oversized)
            reject(new Error("An archive entry exceeds 20 MB."));
          else if (total > 50 * 1024 * 1024 || count > 25)
            reject(
              new Error("ZIP limit is 25 supported files and 50 MB expanded."),
            );
          else resolve(result);
        },
      ),
    );
    if (!Object.keys(entries).length)
      throw new Error("The archive contains no supported light-curve files.");
    const results = [];
    for (const [name, bytes] of Object.entries(entries)) {
      if (bytes.byteLength > LIMIT)
        throw new Error("An archive entry exceeds 20 MB.");
      results.push(
        await decode(
          name,
          bytes.buffer.slice(
            bytes.byteOffset,
            bytes.byteOffset + bytes.byteLength,
          ),
        ),
      );
    }
    return results;
  }
  if (!formats.test(file.name))
    throw new Error("Choose CSV, TSV, TXT, JSON, FITS, FIT or ZIP.");
  return [await decode(file.name, buffer)];
}
