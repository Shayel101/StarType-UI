"""Local preview with read-only access to the existing research run."""
from pathlib import Path
import os
import uvicorn
if __name__ == "__main__":
    path=Path.home()/"Desktop/PREMISE/results/ensemble-apply-3"
    if path.is_dir():
        os.environ.setdefault("STARTYPE_RUN",str(path))
    uvicorn.run("server.archive:app", host="127.0.0.1",port=8000)
