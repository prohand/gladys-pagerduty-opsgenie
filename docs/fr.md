# PagerDuty / Opsgenie

Retrouvez vos astreintes et vos incidents [PagerDuty](https://www.pagerduty.com) et [Opsgenie](https://www.atlassian.com/software/opsgenie) dans Gladys : voyez sur votre tableau de bord qui est d'astreinte et quels incidents sont ouverts, réagissez à un nouvel incident dans une scène, et alertez quelqu'un depuis Gladys quand un problème survient à la maison (congélateur trop chaud, fuite d'eau, alarme de la salle serveur…).

L'intégration utilise les API cloud de PagerDuty et d'Opsgenie : Gladys doit avoir accès à Internet. Elle fonctionne avec PagerDuty, Opsgenie ou les deux à la fois.

## Installation

1. Dans Gladys, ouvrez **Intégrations**, puis le store des intégrations externes.
2. Cherchez **PagerDuty / Opsgenie** et cliquez sur **Installer**.
3. Attendez que le conteneur démarre : l'intégration apparaît dans la liste.

## Configuration

Ouvrez l'onglet **Configuration** de l'intégration, renseignez les comptes que vous utilisez, puis enregistrez. Le bouton **Tester la connexion** vérifie les clés.

### PagerDuty

- **Clé d'API REST** : lit les services, les incidents ouverts, les plannings et les personnes d'astreinte. Dans PagerDuty, **Integrations → API Access Keys → Create New API Key** ; une clé en **lecture seule** suffit. Les comptes hébergés en Europe choisissent la région **Europe**.
- **Clé d'intégration (Events API v2)**, facultative : permet aux scènes de déclencher, acquitter et résoudre des incidents. Dans PagerDuty, ouvrez le service qui doit recevoir les incidents de Gladys, **Integrations → Add an integration → Events API V2**, et copiez son **Integration Key**.

### Opsgenie

- **Clé d'API** : dans Opsgenie, **Settings → Integrations → Add integration → API**, avec les droits **Read** et **Create and Update**. Les comptes hébergés en Europe choisissent la région **Europe**.

### Intervalle de rafraîchissement

Fréquence de lecture des incidents et des astreintes, une minute au minimum (60 s par défaut). Les deux services limitent le nombre de requêtes par compte : gardez quelques minutes si d'autres outils utilisent déjà le même compte.

## Appareils

L'onglet **Découverte** liste, pour chaque compte :

- **un appareil par service PagerDuty**, et **un appareil pour le compte Opsgenie** : nombre d'**incidents déclenchés**, nombre d'**incidents acquittés** et titre du **dernier incident ouvert** ;
- **un appareil par planning** (PagerDuty ou Opsgenie) : **qui est d'astreinte** en ce moment.

Ajoutez ceux qui vous intéressent : ils gardent leur historique, et un service renommé dans PagerDuty garde son appareil. Un service ou un planning créé plus tard apparaît au rafraîchissement suivant.

## Scènes et tableaux de bord

### Déclencheurs de scène

- **Nouvel incident** : un incident PagerDuty ou une alerte Opsgenie a été ouvert.
- **Incident acquitté** : quelqu'un a acquitté un incident ouvert.
- **Incident résolu** : un incident a été résolu (une alerte Opsgenie fermée).
- **Changement d'astreinte** : quelqu'un d'autre est désormais d'astreinte sur un planning.

Les déclencheurs d'incident se filtrent par service (ou compte Opsgenie), par fournisseur et par urgence (les priorités Opsgenie P1 et P2 comptent comme urgence haute). La scène peut utiliser le titre, le service, l'urgence, le fournisseur, la clé, le numéro et le lien de l'incident. **Changement d'astreinte** donne le planning, les personnes désormais d'astreinte et les précédentes.

Les changements sont vus à chaque rafraîchissement : la première lecture après un démarrage enregistre seulement la situation, sans rien déclencher.

### Actions de scène

- **Déclencher un incident** : ouvre un incident PagerDuty (sur le service de la clé d'intégration) ou une alerte Opsgenie, avec un titre, des détails et une gravité (critique, erreur, avertissement, information). Donnez-lui une **clé d'incident** comme `temperature-congelateur` pour mettre à jour le même incident au lieu d'en ouvrir un nouveau à chaque fois. Sortie : la clé de l'incident.
- **Acquitter un incident** et **Résoudre un incident** : par clé d'incident, la sortie de **Déclencher un incident** ou la variable `incident_key` d'un déclencheur. Sur PagerDuty, elles agissent sur les incidents du service de la clé d'intégration.
- **Rafraîchir les incidents** : lit les comptes tout de suite. Sorties : nombre d'incidents ouverts, déclenchés et acquittés.

Exemple : quand la température du congélateur dépasse -15 °C, déclencher l'incident `temperature-congelateur` ; quand elle redescend, le résoudre.

### Widget de tableau de bord

**Tableau des astreintes** : les compteurs d'incidents déclenchés et acquittés, les incidents ouverts (les déclenchés d'abord, avec un lien vers chacun), qui est d'astreinte sur chaque planning, le compte en erreur s'il y en a un, et un bouton **Rafraîchir**.

## Aide

Une question ou un problème ? Posez-la sur le [forum de la communauté Gladys](https://community.gladysassistant.com) ou ouvrez une issue sur le [dépôt GitHub](https://github.com/prohand/gladys-pagerduty-opsgenie/issues).
