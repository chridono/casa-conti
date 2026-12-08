# Casa & Conti

App web personale (installabile su iPhone) per tenere traccia di spese di casa, consumi di luce/gas/acqua, stipendio e obiettivi di risparmio. I dati sono salvati su Supabase (database Postgres online) e protetti da login: ognuno vede solo i propri dati (Row Level Security).

- **Home**: speso del mese, quanto puoi spendere al giorno, consigli, necessarie vs superflue (regola 50/30/20), spese per categoria, ultimi 6 mesi
- **Movimenti**: elenco, ricerca, modifica (impara la categoria dalle correzioni), import CSV N26, export
- **Consumi**: bollette con kWh/Smc/m³, costo medio per unità, andamento 12 mesi
- **Obiettivi**: obiettivi di risparmio con progresso e quota mensile necessaria
- **Impostazioni**: stipendio, % risparmio, budget per categoria, spese fisse, collegamento automatico Apple Pay (Comandi Rapidi)

Nessuna build: sono file statici (index.html, app.js, styles.css) pubblicabili su GitHub Pages.
