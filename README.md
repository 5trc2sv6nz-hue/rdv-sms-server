# Agent RDV - Serveur SMS

## Variables d'environnement à configurer sur Railway

| Variable | Valeur |
|---|---|
| TWILIO_SID | Ton Account SID Twilio |
| TWILIO_TOKEN | Ton Auth Token Twilio |
| TWILIO_FROM | Ton numéro Twilio (ex: +16414664387) |
| CONFIG_SECRET | Un mot de passe de ton choix |

## Endpoints

- `POST /webhook` — appelé par Zapier à chaque nouveau RDV
- `POST /config` — mise à jour de la config depuis l'agent IA
- `GET /config?secret=...` — lecture de la config actuelle
- `GET /` — statut du serveur
