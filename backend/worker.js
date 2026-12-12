const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Content-Type": "application/json; charset=utf-8"
};

const json = (data, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: corsHeaders });

const clean = (value, max = 5000) =>
  String(value ?? "").trim().slice(0, max);

async function sendEmail(env, to, subject, text) {
  if (!env.RESEND_API_KEY || !env.FROM_EMAIL) return false;
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      from: env.FROM_EMAIL,
      to: [to],
      subject,
      text
    })
  });
  if (!response.ok) throw new Error("Email provider rejected the request.");
  return true;
}

async function sendWhatsApp(env, to, body) {
  if (!env.WHATSAPP_TOKEN || !env.WHATSAPP_PHONE_NUMBER_ID || !to) return false;
  const version = env.META_GRAPH_VERSION;
  if (!version) return false;
  const response = await fetch(
    `https://graph.facebook.com/${version}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`,
    {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${env.WHATSAPP_TOKEN}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        messaging_product: "whatsapp",
        recipient_type: "individual",
        to,
        type: "text",
        text: { preview_url: false, body }
      })
    }
  );
  if (!response.ok) throw new Error("WhatsApp provider rejected the request.");
  return true;
}

async function analyseBrief(env, order) {
  if (!env.OPENAI_API_KEY) {
    return {
      division: order.division,
      summary: "Brief diterima dan menunggu analisis AI.",
      questions: ["Apakah ada contoh atau referensi visual?", "Apa hasil utama yang ingin dicapai?"],
      reply: "Terima kasih telah menghubungi ∅ZOR LABS. Brief Anda sudah kami terima. Tim akan meninjau kebutuhan dan menghubungi Anda untuk langkah berikutnya."
    };
  }

  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Authorization": `Bearer ${env.OPENAI_API_KEY}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: env.OPENAI_MODEL || "gpt-4o-mini",
      temperature: 0.3,
      response_format: { type: "json_object" },
      messages: [
        {
          role: "system",
          content: "You are the intake assistant for ∅ZOR LABS, a digital studio. Analyse the customer brief and return JSON with keys summary, questions (array of up to 3 concise clarifying questions), and reply (polite Indonesian acknowledgement). Never promise delivery dates, fixed prices, contract acceptance, or guaranteed outcomes. Do not ask for passwords, API keys, payment card details, or sensitive personal data. Do not claim work has started. State that scope, quote, schedule, and production are confirmed only after studio review."
        },
        {
          role: "user",
          content: JSON.stringify({
            division: order.division,
            service: order.service,
            brief: order.brief,
            budget: order.budget,
            deadline: order.deadline,
            reference: order.reference
          })
        }
      ]
    })
  });
  if (!response.ok) throw new Error("AI provider request failed.");
  const payload = await response.json();
  const raw = payload.choices?.[0]?.message?.content || "{}";
  try {
    return JSON.parse(raw);
  } catch {
    return {
      summary: "Brief diterima dan menunggu peninjauan.",
      questions: [],
      reply: "Terima kasih telah menghubungi ∅ZOR LABS. Brief Anda sudah kami terima untuk ditinjau."
    };
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

    if (url.pathname === "/api/health" && request.method === "GET") {
      return json({ ok: true, service: "ozor-project-assistant", mode: "intake" });
    }

    if (url.pathname === "/api/orders" && request.method === "POST") {
      try {
        const origin = request.headers.get("Origin");
        if (env.ALLOWED_ORIGIN && origin !== env.ALLOWED_ORIGIN) {
          return json({ error: "Origin not allowed." }, 403);
        }

        const input = await request.json();
        if (clean(input.website, 200)) return json({ ok: true });
        const order = {
          name: clean(input.name, 100),
          email: clean(input.email, 150),
          organization: clean(input.organization, 120),
          phone: clean(input.phone, 30),
          division: clean(input.division, 60),
          service: clean(input.service, 120),
          brief: clean(input.brief, 5000),
          budget: clean(input.budget, 100),
          deadline: clean(input.deadline, 20),
          reference: clean(input.reference, 500),
          whatsappConsent: input.whatsappConsent === true
        };

        if (!order.name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(order.email) ||
            !order.division || order.brief.length < 20) {
          return json({ error: "Please complete the required fields." }, 400);
        }

        const id = crypto.randomUUID();
        const createdAt = new Date().toISOString();
        const analysis = await analyseBrief(env, order);

        await env.DB.prepare(
          "INSERT INTO orders (id, created_at, name, email, organization, phone, division, service, brief, budget, deadline, reference, whatsapp_consent, ai_summary, ai_reply, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
        ).bind(
          id, createdAt, order.name, order.email, order.organization, order.phone,
          order.division, order.service, order.brief, order.budget, order.deadline,
          order.reference, order.whatsappConsent ? 1 : 0,
          clean(analysis.summary, 1500), clean(analysis.reply, 2000), "received"
        ).run();

        const customerSubject = "Brief diterima — ∅ZOR LABS";
        const customerText = `Halo ${order.name},\n\n${clean(analysis.reply, 2000)}\n\nRingkasan brief: ${clean(analysis.summary, 1500)}\n\nNomor referensi: ${id}\n\nCatatan: penerimaan brief bukan persetujuan harga, kontrak, atau jadwal produksi.\n\n∅ZOR LABS`;
        const studioText = `PROJECT ORDER ${id}\nNama: ${order.name}\nEmail: ${order.email}\nOrganisasi: ${order.organization}\nWhatsApp: ${order.phone}\nDivisi: ${order.division}\nLayanan: ${order.service}\nBrief: ${order.brief}\nAnggaran: ${order.budget}\nTarget: ${order.deadline}\nReferensi: ${order.reference}\nAI summary: ${clean(analysis.summary, 1500)}\nAI questions: ${(analysis.questions || []).join(" | ")}`;

        const results = await Promise.allSettled([
          sendEmail(env, order.email, customerSubject, customerText),
          sendEmail(env, env.STUDIO_EMAIL || "agskaraproject@gmail.com", `New order — ${order.division} — ${order.name}`, studioText),
          order.whatsappConsent && order.phone
            ? sendWhatsApp(env, order.phone.replace(/[^\d]/g, ""), clean(analysis.reply, 1000))
            : Promise.resolve(false),
          env.STUDIO_WHATSAPP
            ? sendWhatsApp(env, env.STUDIO_WHATSAPP, `New ∅ZOR order: ${order.name} / ${order.division}. Ref: ${id}`)
            : Promise.resolve(false)
        ]);

        return json({
          ok: true,
          orderId: id,
          status: "received",
          message: "Pesanan berhasil diterima.",
          notifications: results.map(x => x.status === "fulfilled" ? x.value : false)
        }, 201);
      } catch (error) {
        return json({ error: "Order could not be processed. Please try again later." }, 500);
      }
    }

    if (url.pathname === "/api/admin/orders" && request.method === "GET") {
      const auth = request.headers.get("Authorization");
      if (!env.ADMIN_TOKEN || auth !== `Bearer ${env.ADMIN_TOKEN}`) {
        return json({ error: "Unauthorized." }, 401);
      }
      const { results } = await env.DB.prepare(
        "SELECT id, created_at, name, email, division, service, ai_summary, status FROM orders ORDER BY created_at DESC LIMIT 100"
      ).all();
      return json({ orders: results });
    }

    return json({ error: "Not found." }, 404);
  }
};
