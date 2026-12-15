# LeurCast licence server

Lets buyers activate LeurCast themselves: the shop creates a purchase and e-mails an **activation key** (`CDKEY-…`), the buyer types
it in LeurCast (Settings › Licence › **Activate online**), and the licence for that computer comes back at once. Removing the licence
in LeurCast gives its seat back, so the same key activates the next computer. Licences still work offline; LeurCast contacts the server
only when the operator presses Activate online or removes a licence.

`server.mjs` has no dependencies (Node 22 or later). It signs with the same private key and keeps the same `ledger.json` as
`tools/license.mjs` and the Licence Maker.

## API

| Request | Body | Answer |
| --- | --- | --- |
| `POST /v1/purchases` (header `Authorization: Bearer <admin token>`) | `{"plan":"pro"\|"studio","name":"Grace Church","seats":1,"major":1,"expires":null,"note":"order 1042"}` | `{"lid":"L-…","activationKey":"CDKEY-…","summary":"…"}` |
| `POST /v1/activate` | `{"key":"CDKEY-…","device":"XXXX-XXXX-XXXX-XXXX"}` | `{"license":"CDLIC1…","summary":"…"}` |
| `POST /v1/release` | `{"license":"CDLIC1…","code":"CDREL1…"}` | `{"summary":"…","inUse":0,"seats":1}` |
| `GET /v1/health` | | `{"ok":true,"keyId":"K-…"}` |

Errors are `{"error":"plain words"}` with status 400, 401, 404, 413 or 429. Requests are JSON only (16 KB at most), 20 a minute per
address, and there is no CORS (only LeurCast and your shop's server call it).

## Deploy on a Linux server (about 15 minutes)

1. A small Linux server with Node 22, and a DNS name for it (for example `licence.leurcast.badua.uk`).
2. Copy LeurCast's `tools/` folder and `package.json` to `/opt/cuedeck-license` (nothing else is needed).
3. Make the user and the key folder, and copy the **existing** signing key there (the one in `keys/`, ID shown by the Licence Maker;
   a new key would make the licences invalid in the builds you have released):
   ```
   sudo useradd --system --home /var/lib/cuedeck-license cuedeck
   sudo install -d -o cuedeck -g cuedeck -m 700 /var/lib/cuedeck-license
   sudo install -o cuedeck -g cuedeck -m 600 keys/license-private.pem /var/lib/cuedeck-license/
   sudo install -o cuedeck -g cuedeck -m 600 keys/ledger.json /var/lib/cuedeck-license/   # if you have issued licences already
   ```
4. Make an admin token for the shop and keep it only here and in the shop's settings:
   ```
   echo "CUEDECK_ADMIN_TOKEN=$(openssl rand -hex 32)" | sudo tee /etc/cuedeck-license.env && sudo chmod 600 /etc/cuedeck-license.env
   ```
5. `deploy/cuedeck-license.service` → `/etc/systemd/system/`, then `sudo systemctl enable --now cuedeck-license`.
6. Install Caddy, put `deploy/Caddyfile` (with your name instead of `licence.example.org`) in `/etc/caddy/Caddyfile`, reload Caddy.
7. Check: `curl https://licence.leurcast.badua.uk/v1/health` shows `"keyId"` equal to the key ID on LeurCast's Licence card.
8. In LeurCast set `LICENSE_SERVER` in `src/shared/license.ts` to `https://licence.leurcast.badua.uk`, build and release. From that
   version on, the Licence card shows **Activate online**.

From then on the ledger lives on the server: issue manual licences there too (`CUEDECK_LICENSE_DIR=/var/lib/cuedeck-license node
tools/license.mjs …`), or copy `ledger.json` back and forth, so seats are never counted in two places. Back up
`/var/lib/cuedeck-license` (key and ledger) off the server.

## Connecting the shop

After a paid order, the shop (its webhook or an automation such as Zapier or Make) sends:

```
POST https://licence.leurcast.badua.uk/v1/purchases
Authorization: Bearer <admin token>
Content-Type: application/json

{"plan":"pro","name":"<buyer or church name>","seats":1,"note":"order <number>"}
```

and puts the `activationKey` from the answer in the receipt e-mail ("Open LeurCast › Settings › Licence › Activate online, and type
this key"). A sale outside the shop: `node tools/license.mjs purchase --plan pro --name "Grace Church"` on the server.

Only a hash of each activation key is stored, so a lost key cannot be looked up: make a new purchase and withdraw the old one
(set `revokedAt` on it in `ledger.json`).
