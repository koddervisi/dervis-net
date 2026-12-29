@echo off
setlocal
cd /d "%~dp0"

echo [Dervis Net] Yerel GPU AI Motoru hazirlaniyor...
if not exist ".venv\Scripts\python.exe" (
  python -m venv .venv
  if errorlevel 1 (
    echo HATA: Python 3.10+ kurulu olmali. https://www.python.org/downloads/
    pause
    exit /b 1
  )
)

call ".venv\Scripts\activate.bat"
python -m pip install --upgrade pip >nul

where nvidia-smi >nul 2>&1
if %errorlevel%==0 (
  echo [Dervis Net] NVIDIA GPU algilandi - PyTorch CUDA kuruluyor...
  pip install torch torchvision --index-url https://download.pytorch.org/whl/cu124
) else (
  echo [Dervis Net] NVIDIA GPU bulunamadi - standart PyTorch kuruluyor...
  pip install torch torchvision
)

pip install -r requirements.txt
echo.
echo [Dervis Net] Yerel GPU AI Motoru http://127.0.0.1:8787 adresinde baslatiliyor...
echo Tarayicida Dervis Net icinden "Yerel RTX AI -> Baglantiyi Test Et" butonuna bas.
uvicorn server:app --host 127.0.0.1 --port 8787
pause
