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

## Ma journée
Onglet « Ma journée » : on choisit les lieux du jour, l'appli trace l'itinéraire routier entre eux (OSRM),
propose l'ordre le plus court et lance le guidage Google Maps avec toutes les étapes.
Sur place, « Je suis arrivé » ouvre la fiche du lieu et propose l'étape suivante. Gardé sur le téléphone.

## Ajouter ou modifier un lieu (dans l'appli)
Onglet Lieux > **Gérer** > code d'accès. On peut alors ajouter un lieu (photo, nom, nom arabe, zone,
position sur la carte, histoire) ou modifier / supprimer un lieu depuis sa fiche.
Les lieux sont partagés : table `ziyarat_lieux` du projet Supabase de l'appli gdc, photos dans le bucket `ziyarat-photos`.
Lecture libre ; l'écriture passe par les fonctions `ziyarat_save_lieu` / `ziyarat_delete_lieu`, qui vérifient le code
(stocké chiffré dans `ziyarat_config`).

## Ajouter ou modifier un lieu (dans le code)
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
