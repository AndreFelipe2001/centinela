import Fastify from "fastify";

export async function startLocalTarget() {
  const app = Fastify({ logger: false });

  app.get("/", async (_, reply) => {
    return reply.type("text/html").send(`<!doctype html>
<html>
  <head>
    <title>Local Target Home</title>
  </head>
  <body>
    <main>
      <h1 id="title">Local Target</h1>
      <a id="details-link" href="/details">See details</a>
    </main>
  </body>
</html>`);
  });

  app.get("/details", async (_, reply) => {
    return reply.type("text/html").send(`<!doctype html>
<html>
  <head>
    <title>Details Page</title>
  </head>
  <body>
    <article>
      <h1 id="page-title">Details Page</h1>
      <p class="price">$19.99</p>
      <button id="confirm">Confirm</button>
    </article>
  </body>
</html>`);
  });

  app.get("/samai", async (request, reply) => {
    const query = request.query as { guid?: string };
    const guid = query.guid ?? "GUID-UNKNOWN";
    return reply.type("text/html").send(`<!doctype html>
<html>
  <head>
    <title>SAMAI Mock</title>
  </head>
  <body>
    <form action="/samai/result" method="get">
      <input type="hidden" name="guid" value="${guid}" />
      <span id="MainContent_Lbldato1">A</span>
      <span id="MainContent_Lbldato2">B</span>
      <span id="MainContent_Lbldato3"> C </span>
      <input id="MainContent_TxtCaptcha2" name="captcha" />
      <button id="MainContent_CmdNoRobot" type="submit">Consultar</button>
    </form>
  </body>
</html>`);
  });

  app.get("/samai/result", async (request, reply) => {
    const query = request.query as { guid?: string; captcha?: string };
    if ((query.captcha ?? "") !== "ABC") {
      return reply.type("text/html").send(`<!doctype html>
<html>
  <head><title>Captcha Error</title></head>
  <body><div id="error">Captcha invalido</div></body>
</html>`);
    }

    const guid = query.guid ?? "GUID-UNKNOWN";
    const rows: Record<string, { radicado: string; clase: string; vigente: string; ponente: string }> = {
      "GUID-001": {
        radicado: "110013336031202500116001100133",
        clase: "Nulidad",
        vigente: "Si",
        ponente: "Dra. Uno"
      },
      "GUID-002": {
        radicado: "110013343062202500138001100133",
        clase: "Reparacion Directa",
        vigente: "No",
        ponente: "Dr. Dos"
      }
    };
    const row = rows[guid] ?? {
      radicado: guid,
      clase: "Desconocida",
      vigente: "N/A",
      ponente: "N/A"
    };

    return reply.type("text/html").send(`<!doctype html>
<html>
  <head><title>Resultado SAMAI</title></head>
  <body>
    <div id="MainContent_lblradicacion">${row.radicado}</div>
    <div id="MainContent_lblclase1">${row.clase}</div>
    <div id="FW_LTR_vigente">${row.vigente}</div>
    <div id="FW_DP_ponente">${row.ponente}</div>
  </body>
</html>`);
  });

  app.get("/contraloria", async (_, reply) => {
    return reply.type("text/html").send(`<!doctype html>
<html>
  <head><title>Contraloria Mock</title></head>
  <body>
    <iframe id="consulta-frame" src="/contraloria/frame"></iframe>
  </body>
</html>`);
  });

  app.get("/contraloria/frame", async (_, reply) => {
    return reply.type("text/html").send(`<!doctype html>
<html>
  <head><title>Contraloria Frame</title></head>
  <body>
    <form action="/contraloria/certificado" method="get">
      <select id="ddlTipoDocumento" name="tipo">
        <option value="">Seleccione</option>
        <option value="CC">CC</option>
        <option value="CE">CE</option>
      </select>
      <input id="txtNumeroDocumento" name="numero" />
      <input type="submit" name="ctl00$MainContent$btnBuscar" value="Buscar" />
    </form>
  </body>
</html>`);
  });

  app.get("/contraloria/certificado", async (request, reply) => {
    const query = request.query as { tipo?: string; numero?: string };
    const filename = `certificado-${query.tipo ?? "NA"}-${query.numero ?? "NA"}.pdf`;
    return reply
      .header("Content-Type", "application/pdf")
      .header("Content-Disposition", `attachment; filename="${filename}"`)
      .send(Buffer.from("%PDF-1.4\n% Mock PDF\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF", "utf8"));
  });

  await app.listen({ port: 0, host: "127.0.0.1" });
  const address = app.server.address();
  if (!address || typeof address === "string") {
    throw new Error("Unable to resolve local target address");
  }

  return {
    app,
    baseUrl: `http://127.0.0.1:${address.port}`
  };
}
