// Zusatz für das Spiel: Eine Abmeldung führt nicht zur Anmeldeseite, die hier ohnehin nur nachgestellt wäre, sondern zurück an den Anfang der Übung.
(() => { const zurueck = () => { if (/^#\/login/.test(location.hash)) { history.replaceState(null, '', '#/home'); location.reload(); } }; addEventListener('hashchange', zurueck); setInterval(zurueck, 400); zurueck(); })();
