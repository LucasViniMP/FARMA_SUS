import os
import sys
from pathlib import Path

venv_python = Path(__file__).resolve().parent / ".venv" / "Scripts" / "python.exe"
if venv_python.is_file() and Path(sys.executable).resolve() != venv_python.resolve():
    import subprocess
    sys.exit(subprocess.call([str(venv_python)] + sys.argv))

try:
    from backend import create_app
except ModuleNotFoundError:
    from farmasus import create_app

app = create_app()

if __name__ == "__main__":
    # O padrão é seguro para uso local. Para teste em outro aparelho na mesma
    # rede, defina FARMASUS_HOST=0.0.0.0 no arquivo .env.
    host = os.getenv("FARMASUS_HOST", "127.0.0.1")
    port = int(os.getenv("FARMASUS_PORT", "5000"))
    app.run(host=host, port=port, debug=False)
