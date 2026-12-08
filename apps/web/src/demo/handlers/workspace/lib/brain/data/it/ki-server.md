---
titel: KI-Server – Betrieb
autor: Alice Berger
aktualisiert: 2026-11-05
tags: [assistent, server, betrieb]
---
# KI-Server

Synology im Serverraum Wels, Rack 2. Läuft als Docker-Compose-Projekt „assistent-nas“.

- Login für alle Dienste: **Pocket ID** mit Passkey
- Second Brain: Git-Server **Forgejo**, ein Repo pro Bereich
- Suche: Qdrant, Embeddings lokal mit EmbeddingGemma 2
- Fernwartung durch den Anbieter über Tailscale, keine offenen Ports
- Backup: nächtlich auf das zweite NAS im Gebäude B

Wartungsfenster: Dienstag 18–19 Uhr.
