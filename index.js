const express = require('express');
const twilio = require('twilio');
const cors = require('cors');

const app = express();
app.use(express.json());
app.use(cors());

const ACCOUNT_SID = process.env.TWILIO_SID;
const AUTH_TOKEN = process.env.TWILIO_TOKEN;
const FROM_NUMBER = process.env.TWILIO_FROM;

// Config stockée en mémoire (mise à jour via l'agent)
let config = {
  msgConfirm: "Bonjour {client_name}, votre RDV \"{event_title}\" est confirmé pour le {event_date} à {event_time}. À très bientôt !",
  reminders: [
    { active: true, delay: 60, unit: "minutes", msg: "Rappel : votre RDV \"{event_title}\" est dans 1 heure ({event_time}). À tout à l'heure !" },
    { active: true, delay: 10, unit: "minutes", msg: "Rappel : votre RDV \"{event_title}\" commence dans 10 minutes. On se retrouve bientôt !" },
    { active: false, delay: 1, unit: "jours", msg: "Bonjour {client_name}, rappel : votre RDV \"{event_title}\" est demain à {event_time}. À bientôt !" }
  ]
};

const scheduledTimers = [];

function fillTemplate(template, vars) {
  return template
    .replace(/{client_name}/g, vars.client_name || '')
    .replace(/{event_title}/g, vars.event_title || '')
    .replace(/{event_date}/g, vars.event_date || '')
    .replace(/{event_time}/g, vars.event_time || '');
}

function toMs(delay, unit) {
  if (unit === 'minutes') return delay * 60 * 1000;
  if (unit === 'heures') return delay * 60 * 60 * 1000;
  if (unit === 'jours') return delay * 24 * 60 * 60 * 1000;
  return 0;
}

async function sendSMS(to, body) {
  const client = twilio(ACCOUNT_SID, AUTH_TOKEN);
  return client.messages.create({ from: FROM_NUMBER, to, body });
}

// Webhook appelé par Zapier quand un RDV est créé
app.post('/webhook', async (req, res) => {
  const { client_name, client_phone, event_title, event_date, event_time, event_start_iso } = req.body;

  if (!client_phone || !event_title) {
    return res.status(400).json({ error: 'Champs manquants : client_phone et event_title requis' });
  }

  const vars = { client_name, event_title, event_date, event_time };
  const eventTime = event_start_iso ? new Date(event_start_iso) : null;
  const now = new Date();

  // SMS de confirmation immédiat
  try {
    await sendSMS(client_phone, fillTemplate(config.msgConfirm, vars));
    console.log(`[${new Date().toISOString()}] Confirmation envoyée à ${client_phone}`);
  } catch (e) {
    console.error('Erreur confirmation:', e.message);
    return res.status(500).json({ error: e.message });
  }

  // Rappels programmés
  if (eventTime) {
    config.reminders.forEach((r, i) => {
      if (!r.active) return;
      const triggerAt = new Date(eventTime.getTime() - toMs(r.delay, r.unit));
      const delay = triggerAt.getTime() - now.getTime();
      if (delay <= 0) {
        console.log(`Rappel ${i+1} déjà passé, ignoré`);
        return;
      }
      const t = setTimeout(async () => {
        try {
          await sendSMS(client_phone, fillTemplate(r.msg, vars));
          console.log(`[${new Date().toISOString()}] Rappel ${i+1} envoyé à ${client_phone}`);
        } catch (e) {
          console.error(`Erreur rappel ${i+1}:`, e.message);
        }
      }, delay);
      scheduledTimers.push(t);
      console.log(`Rappel ${i+1} programmé dans ${Math.round(delay/60000)} min`);
    });
  }

  res.json({ success: true, message: 'Confirmation envoyée, rappels programmés.' });
});

// Endpoint pour mettre à jour la config depuis l'agent
app.post('/config', (req, res) => {
  const { secret, msgConfirm, reminders } = req.body;
  if (secret !== process.env.CONFIG_SECRET) {
    return res.status(401).json({ error: 'Non autorisé' });
  }
  if (msgConfirm) config.msgConfirm = msgConfirm;
  if (reminders) config.reminders = reminders;
  console.log('Config mise à jour');
  res.json({ success: true, config });
});

// Endpoint pour lire la config actuelle
app.get('/config', (req, res) => {
  const { secret } = req.query;
  if (secret !== process.env.CONFIG_SECRET) {
    return res.status(401).json({ error: 'Non autorisé' });
  }
  res.json(config);
});

app.get('/', (req, res) => res.json({ status: 'Agent RDV actif' }));

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Serveur démarré sur le port ${PORT}`));
