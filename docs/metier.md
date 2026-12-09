# Glossaire métier

| Terme                          | Définition                                                                                                                                               |
| ------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **IADE**                       | Infirmier anesthésiste diplômé d'État, affecté aux salles du bloc.                                                                                       |
| **MAR**                        | Médecin anesthésiste-réanimateur. Vacations en salle, consultations, astreintes.                                                                         |
| **Salle**                      | Salle d'opération ; chaque jour, elle reçoit un chirurgien/spécialité, un IADE et un MAR.                                                                |
| **Parité de semaine**          | Semaine ISO paire ou impaire : détermine quel gabarit de planning type s'applique.                                                                       |
| **Gabarit / planning type**    | Affectation habituelle des salles par jour et par parité.                                                                                                |
| **Roulement**                  | Rotation des IADE sur les postes et les jours de repos.                                                                                                  |
| **Volant**                     | IADE non affecté à une salle, disponible pour remplacer.                                                                                                 |
| **Vacation**                   | Demi-journée ou journée de travail d'un MAR (salle, consultation, astreinte, OFF).                                                                       |
| **Jour férié**                 | 11 jours fériés de France métropolitaine. Pas de programme au bloc.                                                                                      |
| **RF (récupération de férié)** | Droit à un jour de récupération quand un férié tombe sur un jour de repos habituel.                                                                      |
| **Vacances scolaires**         | Zone C pour Perpignan ; influencent les demandes de congés. Table à mettre à jour chaque année (`packages/domain/src/calendrier/vacances-scolaires.ts`). |
| **CP**                         | Congés payés ; période de référence 1er juin → 31 mai.                                                                                                   |
| **Secteur**                    | Regroupement de salles : bloc (salles 1 à 12), crori (coronarographie / rythmologie), endo (endoscopie).                                                 |
| **Habilitation**               | Aptitude d'un IADE ou MAR à travailler dans un secteur (1 / 0 / non renseigné) ; matrices dans `referentiels/competences.ts`.                            |
| **Horaire (code)**             | Heure de fin d'un IADE : 14H, 16H, 18H, 20H (arrivée 7h45) ou 11H45 (arrivée 11h45, fin 18h).                                                            |
| **Planning réel**              | Planning effectivement réalisé (importé des tableurs 2026/2027), distinct du planning type.                                                              |

À compléter à chaque module porté.
