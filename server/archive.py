"""Local archive adapter. Only public target queries go to remote archives."""
import os, re, json, math
from pathlib import Path
from io import BytesIO
import requests
from astropy.coordinates import SkyCoord
from astropy import units as u
from astropy.io import fits
from astroquery.mast import Observations, Catalogs
Observations.TIMEOUT=40
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response

from server.context import context
app=FastAPI()
app.get("/context")(context)
app.add_middleware(CORSMiddleware,allow_origins=os.getenv("STARTYPE_ORIGINS","http://127.0.0.1:5173,http://localhost:5173,http://127.0.0.1:5174").split(","),allow_methods=["GET"])

def tap(query):
    result=requests.get("https://gea.esac.esa.int/tap-server/tap/sync",params=dict(REQUEST="doQuery",LANG="ADQL",FORMAT="json",QUERY=query),timeout=30)
    result.raise_for_status()
    return result.json()["data"]

def position(q):
    match=re.fullmatch(r"(?i)Gaia\s*(?:DR3\s*)?(\d{1,19})",q)
    if match:
        rows=tap("SELECT ra, dec FROM gaiadr3.gaia_source WHERE source_id="+match[1])
        if not rows: raise HTTPException(404,"Unknown Gaia DR3 source")
        return SkyCoord(*rows[0],unit="deg")
    match=re.fullmatch(r"(?i)TIC\s*(\d{1,12})",q)
    if match:
        rows=Catalogs.query_criteria(catalog="TIC",ID=match[1])
        if not len(rows): raise HTTPException(404,"Unknown TIC")
        return SkyCoord(rows[0]["ra"],rows[0]["dec"],unit="deg")
    if "," in q:
        ra,dec=map(float,q.split(","))
        if not (0<=ra<360 and -90<=dec<=90): raise ValueError()
        return SkyCoord(ra,dec,unit="deg")
    return SkyCoord.from_name(q)

@app.get("/lookup")
def lookup(q:str=Query(min_length=1,max_length=90)):
    try:
        c=position(q.strip())
        dist=f"DISTANCE(POINT('ICRS',ra,dec),POINT('ICRS',{c.ra.deg},{c.dec.deg}))"
        rows=tap(f"""SELECT TOP 50 source_id,ra,dec,phot_g_mean_mag,bp_rp,parallax,{dist} AS sep
        FROM gaiadr3.gaia_source WHERE 1=CONTAINS(POINT('ICRS',ra,dec),CIRCLE('ICRS',{c.ra.deg},{c.dec.deg},0.01666667)) ORDER BY sep""")
        return [dict(id=str(a),ra=b,dec=d,g=g,color=k,parallax=p,sep=round(s*3600,3)) for a,b,d,g,k,p,s in rows]
    except HTTPException: raise
    except Exception as exc: raise HTTPException(502,"Could not resolve target or reach Gaia. Check the identifier and retry.") from exc

@app.get("/sectors")
def sectors(ra:float=Query(ge=0,lt=360),dec:float=Query(ge=-90,le=90)):
    try:
        c=SkyCoord(ra,dec,unit="deg")
        obs=Observations.query_criteria(coordinates=c,radius=10*u.arcsec,obs_collection="TESS",provenance_name="SPOC",dataproduct_type="timeseries")
        return [dict(tic=str(r["target_name"]),sector=str(r["sequence_number"]),separation=round(c.separation(SkyCoord(r["s_ra"],r["s_dec"],unit="deg")).arcsec,3),obs=str(r["obsid"])) for r in obs if "fast" not in str(r["obs_id"]).lower() and float(r["t_exptime"])>=100][:100]
    except Exception as exc: raise HTTPException(502,"TESS search unavailable.") from exc

@app.get("/curve")
def curve(obs:str=Query(pattern=r"^\d{1,20}$")):
    try:
        products=Observations.get_product_list(obs)
        uri=next(str(r["dataURI"]) for r in products if str(r["dataURI"]).startswith("mast:TESS/") and str(r["productFilename"]).endswith("-s_lc.fits"))
        with requests.get("https://mast.stsci.edu/api/v0.1/Download/file",params={"uri":uri},stream=True,timeout=45) as response:
            response.raise_for_status()
            blob=response.raw.read(16000001,decode_content=True)
        if len(blob)>16000000: raise HTTPException(413,"Product too large")
        with fits.open(BytesIO(blob)) as hdus:
            if 'PDCSAP_FLUX' not in hdus[1].columns.names: raise ValueError()
        return Response(blob,media_type="application/fits")
    except HTTPException: raise
    except Exception as exc: raise HTTPException(502,"No accessible SPOC light curve for this observation.") from exc

@app.get("/research")
def research(source_id:str=Query(default="",pattern=r"^\d{0,19}$")):
    import duckdb
    path=os.getenv("STARTYPE_RUN")
    if not path: raise HTTPException(404,"PREMISE run unavailable. Configure STARTYPE_RUN locally.")
    root=Path(path)
    meta=json.loads((root/"provenance.json").read_text())["ensemble-apply"]
    models=["cnn1d","lgbm","lr","rf","svm"]
    fields=["source_id","star_id","status","p_pms","agreed_full_type","n_abstained"]+[m+s for m in models for s in ("_var","_prob","_abstain","_reason")]
    where="source_id=?" if source_id else "status in ('disagreement','insufficient')"
    with duckdb.connect() as db:
        query="select "+",".join(fields)+" from read_parquet(?) where in_training_set=false and "+where+" order by n_abstained asc, source_id limit 20"
        rows=db.execute(query,[str(root/"predictions.parquet")]+([source_id] if source_id else [])).fetchall()
    return dict(run=meta["run_id"],date=meta["timestamp_utc"],models=models,rows=[dict(zip(fields,[str(row[0])]+[None if isinstance(x,float) and not math.isfinite(x) else x for x in row[1:]])) for row in rows])

@app.get("/catalog")
def catalog(source_id:str=Query(pattern=r"^\d{1,19}$")):
    import duckdb
    path=os.getenv("STARTYPE_CATALOG")
    if not path: raise HTTPException(404,"No local catalogue configured.")
    with duckdb.connect() as db:
        rows=db.execute("select cast(source_id as varchar),ra,dec from read_parquet(?) where source_id=? limit 20",[path,source_id]).fetchall()
    return [dict(id=i,ra=r,dec=d) for i,r,d in rows]
