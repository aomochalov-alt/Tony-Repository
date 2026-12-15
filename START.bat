@echo off
setlocal EnableExtensions DisableDelayedExpansion
chcp 65001 >nul
pushd "%~dp0" || goto folder
echo Планировщик людей - запуск из папки приложения...
if not exist "runtime\python.exe" goto incomplete
if not exist "runtime\python314.dll" goto incomplete
if not exist "runtime\python314.zip" goto incomplete
if not exist "runtime\python314._pth" goto incomplete
if not exist "start_windows.py" goto incomplete
if not exist "offline\openpyxl-3.1.5-py2.py3-none-any.whl" goto incomplete
if not exist "offline\et_xmlfile-2.0.0-py3-none-any.whl" goto incomplete
"runtime\python.exe" -I -S -B -X utf8 "start_windows.py"
if errorlevel 1 goto failed
popd
exit /b 0
:incomplete
echo Не хватает файлов. Скачайте полный ZIP и выберите «Извлечь всё».
echo Рядом со START.bat нужны папки runtime и offline. Устанавливать Python отдельно не нужно.
goto stop
:failed
echo Запуск прерван. Проверьте сообщение выше и право записи в папку.
echo Требуется Windows 10 или 11 x64. При блокировке обратитесь к администратору.
:stop
popd
pause
exit /b 1
:folder
echo Не удалось открыть папку приложения. Распакуйте ZIP в доступную локальную папку.
pause
exit /b 1
