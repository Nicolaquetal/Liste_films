MES FILMS — PWA de suivi des films vus

CONTENU
- index.html : structure de l'application
- style.css : interface responsive
- app.js : ajout, suppression, tri et stockage local
- manifest.webmanifest : configuration PWA
- sw.js : cache hors connexion
- icons/ : icônes Android

LANCEMENT
Une PWA doit être servie depuis une origine sécurisée (HTTPS), ou depuis localhost pour les tests.
Vous pouvez déposer le contenu de ce dossier sur un hébergement statique HTTPS (par exemple GitHub Pages ou Netlify).
Ouvrez ensuite l'adresse dans Chrome sur Android, puis choisissez « Installer l'application » ou « Ajouter à l'écran d'accueil ».

DONNÉES
Les films sont enregistrés dans le localStorage du navigateur sur l'appareil utilisé.
Ils ne sont pas synchronisés entre appareils. Effacer les données du navigateur peut supprimer la collection.
Pensez à ne pas vider les données du site si vous souhaitez conserver votre liste.

TECHNIQUE
HTML5, CSS3 et JavaScript vanilla. Aucun framework et aucune dépendance.
