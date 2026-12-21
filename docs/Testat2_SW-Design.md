# System-Level

| ID | Anforderung | Anmerkungen |
| --- | --- | --- |
| SLR-001 |  Die Funktionssteuerung muss alle erforderlichen Funktionalitäten bereitstellen, um die Geschwindigkeit des Fahrzeugs auf einen vom Fahrer gewünschten Wert einzustellen und automatisch aufrechtzuerhalten|
| SLR-002 | Die Funktionssteuerung muss fahrzeuginterne Informationen verarbeiten und entsprechende Steuerinformationen an das Fahrzeug übermitteln können |
| SLR-003 | Die Funktionssteuerung muss auf ein Fahrzeug mit manueller Schaltung ausgelegt sein |
| SLR-004 | Die Funktionssteuerung darf die Betriebssicherheit des Fahrzeugs nicht gefährden |

# High-Level
## Funktionale Anforderungen

| ID | Anforderung | Anmerkungen |
| --- | --- | --- |
| HLFR-001 | Die Funktionssteuerung muss bei Betätigung des `ON/OFF-Tasters` die GRA von *OFF* nach *STANDBY* und aus *STANDBY* oder *ACTIVE* nach *OFF* schalten. Beim Übergang aus *STANDBY* oder *ACTIVE* in *OFF* wird die Sollgeschwindigkeit verworfen.  | 
| HLFR-002 | Die Funktionssteuerung muss bei Betätigung des `v_soll+`-Tasters oder des `v_soll−`-Tasters in *STANDBY* die Regelung starten (*ACTIVE* an Motorsteuerung senden) und die Sollgeschwindigkeit auf die aktuelle Geschwindigkeit setzen, wenn die Aktivierungsbedingung `ACTIVATE_ALLOWED` erfüllt ist. | 
| HLFR-003 | Die Funktionssteuerung muss bei Betätigung des `PAUSE/RESUME`-Tasters in *STANDBY* die Regelung mit der aktuellen Sollgeschwindigkeit starten (*ACTIVE* an Motorsteuerung senden), wenn die Aktivierungsbedingung `ACTIVATE_ALLOWED` erfüllt ist.| 
| HLFR-004 | Die Funktionssteuerung muss bei Betätigung des `PAUSE/RESUME`-Tasters in *ACTIVE* die Regelung pausieren, die aktuelle Sollgeschwindigkeit speichern und in *STANDBY* übergehen. | 
| HLFR-005 | Die Funktionssteuerung muss bei Betätigung des `Bremspedals` in *ACTIVE* die Regelung pausieren, die aktuelle Sollgeschwindigkeit speichern und in *STANDBY* übergehen. | 
| HLFR-006 | Die Funktionssteuerung muss beim `Auskuppeln` (Trennen von Getriebe und Motor) in *ACTIVE* die Regelung pausieren, die aktuelle Sollgeschwindigkeit speichern und in *STANDBY* übergehen. |
| HLFR-007 | Die Funktionssteuerung muss bei Betätigung des `v_soll+`-Tasters in *ACTIVE* in Schritten von `V_STEP` die Sollgeschwindigkeit erhöhen. Die Sollgeschwindigkeit muss zwischen `V_SOLL_MIN` und `V_SOLL_MAX` liegen. | 
| HLFR-008 | Die Funktionssteuerung muss bei Betätigung des `v_soll−`-Tasters in *ACTIVE* die Sollgeschwindigkeit in Schritten von `V_STEP` verringern. Die Sollgeschwindigkeit muss zwischen `V_SOLL_MIN` und `V_SOLL_MAX` liegen. | 
| HLFR-009 | Die Funktionssteuerung muss in *ACTIVE* eine Beschleunigungsanforderung an den Motor senden, wenn die Ist-Geschwindigkeit kleiner ist als die Soll-Geschwindigkeit. Außerhalb von *ACTIVE* darf sie keine Beschleunigung anfordern. |
| HLFR-010 | Die Funktionssteuerung muss den GRA-Zustand (*OFF*, *STANDBY*, *ACTIVE*) sowie die Sollgeschwindigkeit im Tachoinstrument anzeigen.

## Leistungsanforderungen

| ID | Anforderung | Anmerkungen |
| --- | --- | --- |
| HLPR-001 | Die Funktionssteuerung muss Daten der anderen Fahrzeugkomponenten innerhalb von `T_R` einlesen. | 
| HLPR-002 | Die Funktionssteuerung muss Daten innerhalb von `T_S` an andere Fahrzeugkomponenten senden. | 
| HLPR-003 | Die Funktionssteuerung muss Veränderungen des Funktionsstatus und der Sollgeschwindigkeit innerhalb von `T_CAL` verarbeiten. | 

## Schnittstellen-Anforderungen

| ID | Anforderung | Anmerkungen |
| --- | --- | --- |
| HLIR-001 | Die Funktionssteuerung muss das Signal *DT_Switch_Function* vom Lenkrad-Drucktaster `ON/OFF` empfangen. | 
| HLIR-002 | Die Funktionssteuerung muss das Signal *DT_v_soll_plus* vom Lenkrad-Drucktaster `v_soll+` empfangen. | 
| HLIR-003 | Die Funktionssteuerung muss das Signal *DT_v_soll_neg* vom Lenkrad-Drucktaster `v_soll-` empfangen. | 
| HLIR-004 | Die Funktionssteuerung muss das Signal *DT_Resume* vom Lenkrad-Drucktaster `PAUSE/RESUME` empfangen. | 
| HLIR-005 | Die Funktionssteuerung muss das Signal *Bremspedal* vom Bremsen-Steuergerät empfangen. | 
| HLIR-006 | Die Funktionssteuerung muss das Signal *v_ist* vom Bremsen-Steuergerät empfangen. | 
| HLIR-007 | Die Funktionssteuerung muss das Signal *Kupplungspedal* vom Getriebe-Steuergerät empfangen. | 
| HLIR-008 | Die Funktionssteuerung muss die Beschleunigungsanforderung *a_soll* an das Motor-Steuergerät senden. | 
| HLIR-009 | Die Funktionssteuerung muss das Signal *Funktion aktiv* an das Motor-Steuergerät senden. | 
| HLIR-010 | Die Funktionssteuerung muss das Signal Funktionsstatus *ON/OFF* an die Anzeige im Tachoinstrument senden. | 
| HLIR-011 | Die Funktionssteuerung muss das Signal Funktionsstatus *ACTIVE/STANDBY* an die Anzeige im Tachoinstrument senden. | 
| HLIR-012 | Die Funktionssteuerung muss die Sollgeschwindigkeit *v_soll* an die Anzeige im Tachoinstrument senden. | 

## Anforderungen an Zuverlässigkeit und Betriebssicherheit

| ID | Anforderung | Anmerkungen |
| --- | --- | --- |
| HLRR-001 | Ein interner Fehlerzustand der Funktionssteuerung darf frühestens nach jeweils `MTBF_H` Betriebsstunden im Fahrbetrieb auftreten. | 
| HLRR-002 | Die Funktionssteuerung muss bei Auftreten eines internen Fehlerzustands innerhalb von `T_FAULT` einen definierten sicheren Zustand einnehmen und neu starten. | 
| HLRR-003 | Die Funktionssteuerung muss nach einem Neustart innerhalb von `T_BOOT` betriebsbereit sein. | 
| HLRR-004 | Die Funktionssteuerung muss den Ausfall von Eingangssignalen anderer Fahrzeugkomponenten erkennen. | 
| HLRR-005 | Die Funktionssteuerung muss beim Erkennen eines ausgefallenen Eingangssignals die GRA deaktivieren und alle gespeicherten Daten verwerfen. | 
| HLRR-006 | Die Funktionssteuerung muss nach dem Neustart des Fahrzeugs sicherstellen, dass die GRA deaktiviert ist. | 
| HLRR-007 | Die Funktionssteuerung darf ausschließlich mit Integritäts-geschützten Parametersätzen arbeiten. | 

# Appendix A: Parameter

- Übertragungsverzögerung beim Empfangen *T_R* = `10ms`
- Übertragungsverzögerung beim Senden *T_S* = `10ms`
- Verarbeitungsgeschwindigkeit *T_CAL* = `100ms` 
- Mean Time Between Failures *MTBF* = `10000h` 
- Fehlerreaktionszeit *T_FAULT* = `100ms` 
- Boot-Zeit *T_BOOT* = `500ms`
- Untergrenze Sollgeschwindigkeit *V_SOLL_MIN* = `30 km/h` 
- Obergrenze Sollgeschwindigkeit *V_SOLL_MAX* = `200 km/h`
- Schrittweite Sollgeschwindigkeit *V_STEP* = `5 km/h`
- Aktivierungsbedingung *ACTIVATE_ALLOWED* = `(30 km/h <= v_soll <= 200 km/h AND Bremse == 0 AND Kupplung == 0)`
