"""A TCP link of limited speed for tests: forwards client -> server at RATE bytes/s, server -> client freely.
Small socket buffers on both sides, so it behaves like an upload link, not a router with a huge buffer."""
import socket, sys, threading, time

listen_port, target_port, rate = int(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3])
BUF = 32 * 1024

def pump_up(src, dst):
    try:
        while True:
            t = time.monotonic()
            chunk = src.recv(4096)
            if not chunk:
                break
            dst.sendall(chunk)
            wait = len(chunk) / rate - (time.monotonic() - t)
            if wait > 0:
                time.sleep(wait)
    except OSError:
        pass
    for s in (src, dst):
        try: s.shutdown(socket.SHUT_RDWR)
        except OSError: pass

def pump_down(src, dst):
    try:
        while True:
            chunk = src.recv(65536)
            if not chunk:
                break
            dst.sendall(chunk)
    except OSError:
        pass

srv = socket.socket()
srv.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
srv.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, BUF)
srv.bind(('127.0.0.1', listen_port))
srv.listen(4)
print('ready', flush=True)
while True:
    c, _ = srv.accept()
    c.setsockopt(socket.SOL_SOCKET, socket.SO_RCVBUF, BUF)
    try:
        up = socket.create_connection(('127.0.0.1', target_port))
    except OSError:  # the server is not listening yet: refuse this one, like the real server would
        c.close()
        continue
    up.setsockopt(socket.SOL_SOCKET, socket.SO_SNDBUF, BUF)
    threading.Thread(target=pump_up, args=(c, up), daemon=True).start()
    threading.Thread(target=pump_down, args=(up, c), daemon=True).start()
