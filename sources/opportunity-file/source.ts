import { readFile } from 'node:fs/promises';
import type { Draft } from '../../shared/opportunity.ts';
import { defineSource } from '../source.ts';

/** A file already in the common shape: the way in for data gathered by hand. */
export default defineSource<Draft>({
  id: 'opportunity-file',
  name: 'Fichier Kairos',
  site: 'https://github.com/tritriper/Kairos',
  gives: 'Des opportunités déjà rassemblées à la main, chacune avec le nom et le lien de son site.',
  status: 'once',
  terms: [],
  file: {
    url: null,
    steps: ['Prendre le fichier .json préparé dans le projet.', 'L’importer ici. Il remplace le précédent.'],
    accept: '.json,application/json',
  },
  validDays: 90,

  async *read({ file }) {
    const content: unknown = JSON.parse(await readFile(file, 'utf8'));
    if (!Array.isArray(content)) throw new Error('Le fichier doit être une liste d’opportunités.');
    yield* content;
  },

  map: (draft) => draft,
});
