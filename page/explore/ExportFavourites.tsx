import { Link } from 'react-router';
import type { Notebook } from '../../shared/notebook.ts';
import { Icon } from '../Icon.tsx';
import { changeView, writeView, type View } from './address.ts';
import { dayOf } from './days.ts';
import { favouritesCsv } from './export.ts';
import type { Idea } from './ideas.ts';
import { favouritesOf, pages } from './notebook.ts';

interface Props {
  notebook: Notebook;
  all: Idea[];
  view: View;
  now: string;
}

/** The favourites on the map of Kairos, or in a file for Google My Maps. Works without network. */
export function ExportFavourites({ notebook, all, view, now }: Props) {
  const count = favouritesOf(notebook, all).length;
  if (count === 0) return null;
  // Without a sheet, nobody knows where they are any more.
  const gone = Object.values(pages(notebook, all)).flat().filter(({ entry, idea }) => entry.favourite && !idea).length;
  const map = changeView(view, { display: 'map', onlyFavourites: true, panel: null });
  const save = () => {
    const link = document.createElement('a');
    link.href = URL.createObjectURL(new Blob([favouritesCsv(notebook, all, now)], { type: 'text/csv' }));
    link.download = `kairos-favoris-${dayOf(now)}.csv`;
    link.click();
    // Some browsers only start reading it a little later.
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
  };
  return (
    <div className="export">
      <div className="actions">
        <Link className="button" to={{ pathname: '/', search: writeView(map).toString() }}><Icon name="map" />Mes favoris sur la carte</Link>
        <button className="button" onClick={save}><Icon name="export" />Exporter</button>
      </div>
      <details>
        <summary>Les mettre dans Google My Maps</summary>
        <p>
          <b>Exporter</b> enregistre un tableau de {count} favori{count > 1 && 's'}, faits ou non, avec tes notes.
          {gone > 0 && ` ${gone} autre${gone > 1 ? 's' : ''}, que ${gone > 1 ? 'leur' : 'sa'} source ne donne plus, n’y ${gone > 1 ? 'sont' : 'est'} pas.`}
          {' '}La suite se fait sur un ordinateur, dans <a href="https://www.google.com/maps/d/" target="_blank" rel="noreferrer">My Maps</a>.
        </p>
        <p><b>La première fois :</b> crée une carte, clique sur « Importer » et choisis le fichier. Coche Latitude et Longitude, puis Nom pour le titre.</p>
        <p>
          <b>Les fois suivantes :</b> dans le menu du calque, « Réimporter et fusionner », « Réimporter », puis « Mettre à jour les
          éléments correspondants ». Choisis Identifiant des deux côtés : rien en double, et ce qui n’est plus favori s’en va.
        </p>
      </details>
    </div>
  );
}
