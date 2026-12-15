@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
pushd "%~dp0" || goto failed
echo Смена WFM - проверка Python...
py -3 -I -S -c "import sys; sys.exit(sys.version_info[:2] < (3,10))" >nul 2>&1
if not errorlevel 1 goto usepy
python -I -S -c "import sys; sys.exit(sys.version_info[:2] < (3,10))" >nul 2>&1
if not errorlevel 1 goto usepython
echo Не найден Python 3.10 или новее. Установите Python с https://www.python.org/downloads/windows/
echo При установке выберите Add Python to PATH и повторите запуск START.bat.
goto failed
:usepy
py -3 -I -S -X utf8 start_windows.py
goto done
:usepython
python -I -S -X utf8 start_windows.py
:done
if errorlevel 1 goto failed
popd
exit /b 0
:failed
echo Запуск прерван. Распакуйте архив целиком в папку с правом записи и проверьте README.md.
pause
exit /b 1
