# Narration française

Les archives contiennent les 2 527 versets des Téhilim, en français, dans l’ordre du livre. Chaque fichier MP3 correspond à un verset de la Bible du Rabbinat de 1899, domaine public, via Sefaria. Le texte du livre reste inchangé.

La narration de synthèse a été créée avec [Piper, voix française SIWIS medium](https://huggingface.co/rhasspy/piper-voices/tree/main/fr/fr_FR/siwis/medium), à partir du [corpus SIWIS de l’Université d’Édimbourg](https://datashare.is.ed.ac.uk/handle/10283/2353), sous [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Elle comporte des pauses, une mise à niveau du volume et un encodage MP3 mono à 64 kbit/s. Aucune intention de prière ni donnée privée ne sert à la synthèse.

Pour recréer les archives après un changement du texte, préparer la bibliothèque avec `python scripts/bundle_psalms.py` puis lancer `python scripts/psalm_recordings.py --record`. Le script vérifie le texte des lots, ignore les lots valides et contrôle les fichiers avant publication. Seuls les MP3 décompressés sont servis. La génération quotidienne utilise la même voix pour les indications du Sidour, les explications et l’alternance du Tanya. Les versets du ‘Houmach sont préparés pour les quinze dernières dates du fichier d’études.
