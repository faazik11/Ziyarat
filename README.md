# Ziyarat · Médine et La Mecque

Guide de voyage pour visiter des lieux historiques autour de Médine et de La Mecque :
une carte avec les lieux numérotés, et pour chaque lieu une fiche avec photo, nom arabe, histoire et itinéraire.
Les textes viennent de la note de voyage partagée par ma sœur (orthographe corrigée seulement).

**En ligne :** https://faazik11.github.io/Ziyarat/

## Comment ça marche
- **Appli** : TypeScript + Vite, publiée sur GitHub Pages à chaque push sur `main`, installable sur l'écran d'accueil.
- **Carte** : Leaflet + OpenStreetMap France (bascule auto sur OSM puis OpenTopoMap). Bouton « Me localiser » pour voir sa position et la distance jusqu'à chaque lieu.
- **Itinéraire** : chaque fiche ouvre Google Maps ou Plans (Apple) avec le guidage jusqu'au lieu.
- **Hors ligne** : le service worker (`public/sw.js`) garde l'appli, les photos et les morceaux de carte déjà vus.
  Astuce : avant le voyage, ouvrir l'appli avec du réseau et zoomer sur chaque zone pour que la carte soit dispo sans connexion.
- **Lieux visités** : cochés dans chaque fiche, gardés sur le téléphone (pas de compte, pas de base de données).

## Ajouter ou modifier un lieu
Tout est dans `src/data.ts` : un bloc par lieu (nom, nom arabe, zone, coordonnées GPS, photo, histoire paragraphe par paragraphe).
Les photos vont dans `public/photos/` (JPEG, ~1400 px de large suffit).
Si une photo est ajoutée, l'ajouter aussi à la liste `SHELL` de `public/sw.js` et changer `CACHE` (`ziyarat-v2`…) pour qu'elle soit dispo hors ligne.

Positions à vérifier sur place : Bir Ar-Rawhah et Bir Ach-Chifa (marquées « approximatif »).

## Sur le téléphone
- **Android (Chrome)** : ouvre le lien, touche **Installer** dans le bandeau (ou ⋮ > **Ajouter à l'écran d'accueil**).
- **iPhone** : Safari > **Partager** > **Sur l'écran d'accueil**, puis ouvre l'appli **depuis l'icône**.

## Développement
```bash
npm install
npm run dev
```
