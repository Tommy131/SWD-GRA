---
title: "Anforderungen an eine mögliche Funktionssteuerung einer Geschwindigkeitsregelanlage (GRA)"
subtitle: "im Kurs Software-Design und Datenbank-Systeme | WiSe 26/27"
---

# Systemverständnis: Was soll entwickelt werden?

- Auftragnehmer soll eine Geschwindigkeitsregelanlage (GRA) für ein Personenkraftfahrzeug entwickeln
- Kernaufgabe der GRA: Geschwindigkeit des Fahrzeugs auf einen vom Fahrer gewünschten Wert einstellen und automatisch aufrechterhalten
- Die Funktionssteuerung muss auf ein Fahrzeug mit manueller Schaltung ausgelegt sein
- Innerhalb der Systemgrenze liegen Software (und Hardware) des Funktionssteuergeräts der GRA
- Fahrzeugkomponenten außerhalb der Funktionssteuerung (wie Fahrzeug-Sensoren, Bedienelemente, ...) liegen außerhalb der Systemgrenze und müssen als Systemkontext berücksichtigt werden

# Architektur und Funktionslogik: Wie soll das System aufgebaut sein? (1)

*(die folgenden Punkte sollen zusätzlich in der Fahrzeugdemonstration unter dem Reiter Simulation abgebildet werden)*

- Funktionssteuerung erhält von den Fahrzeug-Komponenten:
  - Lenkrad
    - `ON/OFF`
    - `v_soll+`
    - `v_soll−`
    - `PAUSE/RESUME`
  - Bremse
    - `Bremspedal`
    - `Ist-Geschwindigkeit`
  - Kupplung
    - `Kupplungspedal`

- Funktionssteuerung sendet an Fahrzeug-Komponenten:
  - Motor
    - `Beschleunigungsanforderung`
      - keine (!) Bremsanforderung
    - `GRA-Status`
  - Anzeige
    - `GRA-Status`
    - `Soll-Geschwindigkeit`

# Architektur und Funktionslogik: Wie soll das System aufgebaut sein? (2)

*(Zustandsdiagramm hier einfügen)*

# Architektur und Funktionslogik: Wie soll das System aufgebaut sein? (3)

*(Zustandsübergangsmatrix hier einfügen)*

| Ereignis | OFF | STANDBY | ACTIVE |
|---|---|---|---|
| ON/OFF-Taster betätigt | STANDBY | OFF | OFF |
| Sollgeschwindigkeit+ betätigt | – | ACTIVE* | - |
| Sollgeschwindigkeit− betätigt | – | ACTIVE* | - |
| Pause/Resume-Taster betätigt | – | ACTIVE* | STANDBY |
| Bremse betätigt | – | - | STANDBY |
| Kupplung getrennt | – | - | STANDBY |

*(als Fußnote einfügen:)*
*Aktivierungsbedingung für den Übergang von STANDBY nach ACTIVE:

1. `30 km/h <= Soll-Geschwindigkeit <= 200 km/h`
2. `Bremse inaktiv`
3. `Kupplung inaktiv`

# Architektur und Funktionslogik: Wie soll das System aufgebaut sein? (4)

## Weitere Design-Entscheidungen
- die GRA soll nur im Bereich von 30-200 km/h aktiviert sein können
- Betätigung von `v_soll+`/`v_soll−` im Standby-Zustand startet GRA und setzt Sollgeschwindigkeit auf aktuelle Geschwindigkeit
- Betätigung von `PAUSE/RESUME` im Standby-Zustand startet GRA mit aktueller Sollgeschwindigkeit
  - Sollgeschwindigkeit wird bei Pausierung der GRA zwischengespeichert
- Erhöhung/Verringerung von Sollgeschwindigkeit durch Betätigung von `v_soll+`/`v_soll−` nur im Aktivzustand möglich
- nach einem einmaligen Auskuppeln muss die GRA manuell wieder aktiviert werden
- die Sollgeschwindigkeit kann nur mit einer einzigen festen Schrittweite inkrementiert bzw. dekrementiert werden

# Funktionale Anforderungen: Welche Funktionen muss die Software bereitstellen?

- leiten sich aus der Zustandsübergangsmatrix und den weiteren Design-Entscheidungen ab
- Bsp.:

| ID | Anforderung |
| --- | --- |
| HLFR-001 | Die Funktionssteuerung muss bei Betätigung des `ON/OFF-Tasters` die GRA von *OFF* nach *STANDBY* und aus *STANDBY* oder *ACTIVE* nach *OFF* schalten. Beim Übergang aus *STANDBY* oder *ACTIVE* in *OFF* wird die Sollgeschwindigkeit verworfen. |
| HLFR-003 | Die Funktionssteuerung muss bei Betätigung des `PAUSE/RESUME`-Tasters in *STANDBY* die Regelung starten (*ACTIVE* an Motorsteuerung senden) und die Sollgeschwindigkeit auf die zuletzt gespeicherte Geschwindigkeit setzen, wenn die Aktivierungsbedingung `ACTIVATE_ALLOWED` erfüllt ist. | 
| HLFR-007 | Die Funktionssteuerung muss bei Betätigung des `Sollgeschwindigkeit+`-Tasters in *ACTIVE* in Schritten von `V_STEP` die Sollgeschwindigkeit erhöhen. Die Sollgeschwindigkeit muss zwischen `V_SOLL_MIN` und `V_SOLL_MAX` liegen. | 
| HLFR-010 | Die Funktionssteuerung muss den GRA-Zustand (*OFF*, *STANDBY*, *ACTIVE*) sowie die Sollgeschwindigkeit im Tachoinstrument anzeigen.

# Leistungsanforderungen: Wie schnell und effizient muss die Software arbeiten?

- Bsp.:
| ID | Anforderung |
| --- | --- | 
| HLPR-001 | Die Funktionssteuerung muss Daten der anderen Fahrzeugkomponenten innerhalb von `T_R` einlesen. | 
| HLPR-002 | Die Funktionssteuerung muss Daten innerhalb von `T_S` an andere Fahrzeugkomponenten senden. | 
| HLPR-003 | Die Funktionssteuerung muss Veränderungen des Funktionsstatus und der Sollgeschwindigkeit innerhalb von `T_CAL` verarbeiten. | 

# Schnittstellen-Anforderungen: Wie muss die Software mit ihrer Umgebung kommunizieren?

- Spezfikation auf Basis von Funktionslogik und Systemkontext
- Bsp.:
| ID | Anforderung |
| --- | --- |
| HLIR-001 | Die Funktionssteuerung muss das Signal *DT_Switch_Function* vom Drucktaster `ON/OFF` am Lenkrad empfangen. | 
| HLIR-004 | Die Funktionssteuerung muss das Signal *DT_Resume* vom Drucktaster `Pause/Resume` am Lenkrad empfangen. | 
| HLIR-007 | Die Funktionssteuerung muss das Signal *Kupplungspedal* vom Getriebe-Steuergerät empfangen. | 
| HLIR-012 | Die Funktionssteuerung muss die Sollgeschwindigkeit *v_soll* an die Anzeige im Tachoinstrument senden. | 

# Zuverlässigkeit und Betriebssicherheit: Wie zuverlässig und sicher muss die Software funktionieren?

- Bsp.:
| ID | Anforderung |
| --- | --- |
| HLRR-001 | Ein interner Fehlerzustand der Funktionssteuerung darf frühestens nach jeweils `MTBF_H` Betriebsstunden im Fahrbetrieb auftreten. | 
| HLRR-002 | Die Funktionssteuerung muss bei Auftreten eines internen Fehlerzustands innerhalb von `T_FAULT` einen definierten sicheren Zustand einnehmen und neu starten. | 
| HLRR-003 | Die Funktionssteuerung muss nach einem Neustart innerhalb von `T_BOOT` betriebsbereit sein. | 
| HLRR-007 | Die Funktionssteuerung darf ausschließlich mit Integritäts-geschützten Parametersätzen arbeiten. | 

# Methodik und KI-Nutzung: Wie sind wir vorgegangen? 
- Erarbeitung des Systemverständnis und verschiedener Anforderungen in Einzelarbeit
- Anschließende Festlegung der Architektur und Funktionslogik in einer Gruppendiskussion
- Festlegung und Ausformulierung der Anforderungen innerhalb einer Gruppendiskussion

- Nutzung von LLMs, um domänenspezifisches Wissen zu ergänzen
  - Funktionsweise von Fahrzeugsteuergeräten besser verstehen
  - geeignete Parameter-Werte zu erhalten
- Unterstützung bei Erstellung der Animationen und Design der Präsentation