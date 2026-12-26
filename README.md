# Kuitit

Kuittisovellus iPhonelle. Kuvaa kuitti, niin sovellus lukee tekstin, täyttää kaupan,
päivän ja summan sekä ehdottaa ryhmää.

- Kuitit ryhmittäin, ryhmille oma nimi, väri ja ikoni
- Tekstin esikatselu listassa, koko teksti kuitin Teksti-välilehdellä
- Takuun päättymispäivä (luetaan kuitista, jos se on mainittu) ja pian päättyvät takuut
- Kuitin kuvan jakaminen
- Ryhmän valinta oppii omista korjauksista
- Valittavat taustavärit ja teemataustat
- Haku kuittien tekstistä
- Toimii ilman nettiä ensimmäisen latauksen jälkeen
- Varmuuskopio tiedostoon ja palautus

Kuvat ja tekstit tallentuvat vain puhelimeen. Niitä ei lähetetä palvelimelle.

## Asennus iPhoneen (iOS 16.4 tai uudempi)

1. Julkaise tämä kansio https-osoitteessa, esimerkiksi GitHub Pagesissa:
   Settings → Pages → Deploy from a branch → haara ja `/ (root)`.
   Yksityisestä reposta Pages vaatii maksullisen GitHub-tilin.
2. Avaa osoite iPhonen Safarissa.
3. Paina Jaa → Lisää Koti-valikkoon ja avaa sovellus kuvakkeesta.

Lisää sovellus Koti-valikkoon ennen kuin tallennat kuitteja: Safarin ja Koti-valikon
sovelluksen tiedot ovat erilliset.

## Kehitys

Ei käännösvaihetta eikä asennettavia riippuvuuksia.

```bash
npm start
```

```bash
npm test
```

Kun muutat tiedostoja, kasvata `SHELL`-versiota tiedostossa `sw.js`, jotta puhelimet saavat päivityksen.

`ocr/` sisältää valmiina tesseract.js 7.0.0:n, sen ytimen ja suomen kielimallin (Apache 2.0).

Ennen julkaisua: varmista, että tallennetut kuitit säilyvät päivityksessä.

```bash
npm run test:paivitys
```
