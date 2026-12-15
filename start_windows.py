"""Offline Windows entry point. Load the two pure Python wheels directly."""
import os
import sys
import webbrowser
from pathlib import Path
from threading import Timer

root = Path(__file__).resolve().parent
os.chdir(root)
wheels = [root / 'offline' / name for name in
          ('openpyxl-3.1.5-py2.py3-none-any.whl', 'et_xmlfile-2.0.0-py3-none-any.whl')]
sys.path[:0] = [str(root), *map(str, wheels)]


def main():
    if not all(p.is_file() for p in wheels):
        sys.exit('Нет файлов в папке offline. Распакуйте весь архив заново.')
    from server import Handler, HTTPServer, load
    with (root / '.smena.lock').open('a+b') as lock:
        if os.name == 'nt':
            import msvcrt
            lock.seek(0)
            try:
                msvcrt.locking(lock.fileno(), msvcrt.LK_NBLCK, 1)
            except OSError:
                sys.exit('Эта копия уже запущена. Откройте адрес из первого окна.')
        try:
            server = HTTPServer(('127.0.0.1', 8000), Handler)
        except OSError:
            server = HTTPServer(('127.0.0.1', 0), Handler)
        with server:
            server.state = load()
            url = f'http://127.0.0.1:{server.server_port}/'
            print('Откройте в браузере', url, flush=True)
            print('Оставьте это окно открытым. Для остановки нажмите Ctrl+C.', flush=True)
            if '--no-browser' not in sys.argv:
                Timer(0.35, webbrowser.open, args=(url,)).start()
            server.serve_forever()


if __name__ == '__main__':
    try:
        main()
    except KeyboardInterrupt:
        print('Сервер остановлен.')
