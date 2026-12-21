"""Small, explicit cone searches. Always return alternatives, never automatic matches."""
from astropy.coordinates import SkyCoord
from astropy import units as u
from astroquery.vizier import Vizier
from astroquery.simbad import Simbad
from fastapi import HTTPException, Query

catalogs={'2MASS':'II/246/out','AllWISE':'II/328/allwise','LAMOST':'V/164/dr5','ZTF':'II/367/ztfvar'}

def context(survey:str,ra:float=Query(ge=0,lt=360),dec:float=Query(ge=-90,le=90)):
    center=SkyCoord(ra,dec,unit='deg')
    if survey not in catalogs and survey!='SIMBAD': raise HTTPException(400,"Unsupported survey")
    try:
        if survey=='SIMBAD':
            result=Simbad.query_region(center,radius=5*u.arcsec)
            tables=[] if result is None else [result]
        else:
            tables=Vizier(columns=['+_r','*'],row_limit=10).query_region(center,radius=5*u.arcsec,catalog=catalogs[survey])
        return dict(catalog=catalogs.get(survey,survey),matches=[{key:str(row[key])[:140] for key in table.colnames[:30]} for table in tables for row in table[:10]])
    except Exception as exc: raise HTTPException(502,"Survey lookup unavailable. Retry later.") from exc
