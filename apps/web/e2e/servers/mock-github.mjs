// A stand-in for GitHub's OAuth endpoints during end-to-end tests (localhost only).
import { createServer } from "node:http";

const port = Number(process.env.PORT ?? 3299);
// Every sign-in is a different user, so parallel tests never see each other's reports.
let next = 4242;
createServer((req, res) => {
  const url = new URL(req.url ?? "/", `http://127.0.0.1:${port}`);
  if (url.pathname === "/login/oauth/authorize") {
    const back = new URL(url.searchParams.get("redirect_uri") ?? "");
    back.searchParams.set("code", `e2e-code-${next++}`);
    back.searchParams.set("state", url.searchParams.get("state") ?? "");
    res.writeHead(302, { location: back.toString() }).end();
  } else if (url.pathname === "/login/oauth/access_token" && req.method === "POST") {
    let body = "";
    req.on("data", (c) => (body += c));
    req.on("end", () => {
      const n = /e2e-code-(\d+)/.exec(body)?.[1];
      res
        .writeHead(200, { "content-type": "application/json" })
        .end(
          JSON.stringify(
            n
              ? { access_token: `e2e-access-token-${n}`, token_type: "bearer" }
              : { error: "bad_verification_code" },
          ),
        );
    });
  } else if (url.pathname === "/user") {
    const n = /^Bearer e2e-access-token-(\d+)$/.exec(req.headers.authorization ?? "")?.[1];
    res
      .writeHead(n ? 200 : 401, { "content-type": "application/json" })
      .end(
        JSON.stringify(
          n ? { id: Number(n), login: `octo-tester-${n}`, avatar_url: "" } : { message: "Bad credentials" },
        ),
      );
  } else if (url.pathname === "/health") {
    res.writeHead(200).end("ok");
  } else res.writeHead(404).end();
}).listen(port, "127.0.0.1");
