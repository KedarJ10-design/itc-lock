import http from "node:http";

const HOST = "0.0.0.0";
const PORT = Number(process.env.PORT) || 8080;

function sendJson(res, statusCode, payload, headOnly = false) {
  const body = JSON.stringify(payload, null, 2);
  res.writeHead(statusCode, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
  });
  res.end(headOnly ? undefined : body);
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || "/").split("?")[0];
  const isHead = req.method === "HEAD";

  if ((req.method === "GET" || isHead) && (urlPath === "/" || urlPath === "/health")) {
    return sendJson(
      res,
      200,
      {
        status: "ok",
        service: "itc-lock-smoke",
        phase: "pre-event-readiness",
        compliance: "Plan and sketch beforehand; prototype built on 5 Dec",
        port: PORT,
        timestamp: new Date().toISOString(),
      },
      isHead
    );
  }

  return sendJson(
    res,
    404,
    {
      status: "not_found",
      method: req.method,
      path: urlPath,
    },
    isHead
  );
});

server.listen(PORT, HOST, () => {
  console.log(
    JSON.stringify({
      event: "server_started",
      service: "itc-lock-smoke",
      host: HOST,
      port: PORT,
    })
  );
});

function shutdown(signal) {
  console.log(JSON.stringify({ event: "shutdown_initiated", signal }));
  server.close((err) => {
    if (err) {
      console.error(JSON.stringify({ event: "shutdown_error", error: err.message }));
      process.exit(1);
    }
    console.log(JSON.stringify({ event: "shutdown_complete", signal }));
    process.exit(0);
  });
}

process.on("SIGTERM", () => shutdown("SIGTERM"));
process.on("SIGINT", () => shutdown("SIGINT"));
