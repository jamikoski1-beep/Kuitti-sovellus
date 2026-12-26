# Kuitit

Staattinen PWA ilman käännösvaihetta. Käyttäjän kuitit ovat vain laitteen IndexedDB:ssä, joten niitä ei voi palauttaa, jos päivitys rikkoo ne.

Ennen jokaista julkaisua (push julkaisee GitHub Pagesiin):

1. Kasvata `SHELL`-versiota tiedostossa `sw.js`, jos sovelluksen tiedostot muuttuivat.
2. Aja `npm test` ja `npm run test:paivitys`. Älä julkaise, jos jompikumpi epäonnistuu.

Tietoihin liittyvät säännöt:

- Älä muuta tietokannan nimeä `kuitit`, taulujen nimiä tai avaimia äläkä poista tauluja tai kenttiä.
- Uusi kenttä: anna vanhoille kuiteille ja ryhmille oletusarvo lukuvaiheessa (ks. `withIcon` ja `warranty` tiedostossa `app.js`).
- Service workerin siivous saa poistaa vain `caches`-välimuisteja, ei koskaan IndexedDB:tä tai localStoragea.
- Älä vaihda julkaisuosoitetta tai repon nimeä: tiedot ovat osoitekohtaisia.
