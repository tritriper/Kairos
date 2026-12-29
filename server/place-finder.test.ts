import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { PlaceName } from '../shared/place-name.ts';
import { PlaceFinder } from './place-finder.ts';

// Written by hand, positions rounded: enough to tell places apart.
const place = (name: string, kind: string, district: string, lat: number, lon: number, isFormer = false): PlaceName => ({
  name, kind, isFormer, districts: district.split(', '), lat, lon,
});
const finder = new PlaceFinder([
  place('Auckland', 'City', 'Auckland', -36.9, 174.8),
  place('Kumeū', 'Town', 'Auckland', -36.8, 174.6),
  place('Marlborough', 'Suburb', 'Auckland', -36.8, 174.7),
  place('Picton', 'Town', 'Marlborough District', -41.3, 174),
  place('Lincoln', 'Suburb', 'Auckland', -36.9, 174.6),
  place('Lincoln', 'Town', 'Selwyn District', -43.6, 172.5),
  place('Wellington', 'City', 'Wellington City', -41.3, 174.8),
  place('Northland', 'Suburb', 'Area Outside Territorial Authority, Wellington City', -41.3, 174.8),
  place('Masterton', 'Town', 'Masterton District', -40.9, 175.7),
  place('Whanganui', 'City', 'Whanganui District', -39.9, 175),
  place('Whanganui', 'Locality', 'Taupo District', -38.8, 175.7),
  place('Whitianga', 'Locality', 'Thames-Coromandel District', -36.8, 175.7),
  place('Whitianga', 'Locality', 'Ōpōtiki District', -37.8, 177.6),
  place('Akaroa', 'Locality', 'Tararua District', -40.6, 176.3),
  place('Akaroa', 'Town', 'Christchurch City', -43.8, 173),
  place('Christchurch', 'City', 'Christchurch City', -43.5, 172.6),
  place('Saint Kilda', 'Suburb', 'Dunedin City', -45.9, 170.5),
  place('Mount Cook', 'Suburb', 'Wellington City', -41.3, 174.8),
  place('Mount Cook', 'Town', 'Mackenzie District', -43.7, 170.1, true),
  place('Franz Josef/Waiau', 'Village', 'Westland District', -43.4, 170.2),
  place('Lake Tekapo', 'Locality', 'Mackenzie District', -44, 170.5),
  place('Blackball', 'Locality', 'Grey District', -42.4, 171.4),
  place('Hokitika', 'Town', 'Westland District', -42.7, 171),
  place('Riverside', 'Locality', 'Westland District', -43.4, 170.3),
  place('Riverside', 'Locality', 'Carterton District', -41, 175.6),
  place('Ōtorohanga', 'Locality', 'Ōtorohanga District', -38.2, 175.2),
  place('Te Waipounamu / South Island', 'Island', 'Mackenzie District', -43.5, 171.1),
  place('Avalon', 'Locality', 'Hurunui District', -42.8, 172.8),
  place('Avalon', 'Place', 'Hurunui District', -42.8, 172.8),
]);

/** « Town (council) », or the reason. */
function find(address: string, region?: string): string {
  const found = finder.find(address, region);
  return typeof found === 'string' ? found : `${found.name} (${found.districts.at(-1)})`;
}
const all = (cases: [string, string][]) => {
  for (const [address, expected] of cases) assert.equal(find(address), expected, address);
};

test('a town is found however the site writes it', () => {
  all([
    ['kumeu', 'Kumeū (Auckland)'],
    ['St. Kilda', 'Saint Kilda (Dunedin City)'],
    ['Tekapo', 'Lake Tekapo (Mackenzie District)'],
    ['ChCh', 'Christchurch (Christchurch City)'],
    ['Auckland CBD', 'Auckland (Auckland)'],
    ['Franz Josef', 'Franz Josef/Waiau (Westland District)'],
    ['Wellington 6011, New Zealand', 'Wellington (Wellington City)'],
  ]);
});

test('an address gives its most precise place, near the town that ends it', () => {
  all([
    ['12 Main Road, Kumeu, Auckland 0810, New Zealand', 'Kumeū (Auckland)'],
    ['The Blackball, Auckland', 'Auckland (Auckland)'],
    ['Blackball, Auckland', 'Auckland (Auckland)'],
    ['Masterton, Wellington', 'Masterton (Masterton District)'],
    ['Northland (Wellington)', 'Northland (Wellington City)'],
  ]);
});

test('a venue named like a far-away village never moves the event there', () => {
  all([
    ['Riverside, Hokitika', 'Hokitika (Westland District)'],
    ['Riverside, Wellington', 'plusieurs lieux possibles : « Riverside »'],
    ['Hall, Nowhere, Hokitika', 'Hokitika (Westland District)'],
  ]);
});

test('a big town wins over a hamlet of the same name', () => {
  all([
    ['Whanganui', 'Whanganui (Whanganui District)'],
    ['Akaroa', 'Akaroa (Christchurch City)'],
    ['Whitianga', 'Whitianga (Thames-Coromandel District)'],
    ['Otorohanga, Waikato', 'Ōtorohanga (Ōtorohanga District)'],
    ['Avalon', 'Avalon (Hurunui District)'],
  ]);
});

test('when several places are possible, only the region can tell', () => {
  all([
    ['Lincoln', 'plusieurs lieux possibles : « Lincoln »'],
    ['Mount Cook', 'plusieurs lieux possibles : « Mount Cook »'],
    ['Lincoln, Canterbury', 'Lincoln (Selwyn District)'],
  ]);
  assert.equal(find('Lincoln', 'Auckland'), 'Lincoln (Auckland)');
  assert.equal(find('Mt Cook', 'South Canterbury'), 'Mount Cook (Mackenzie District)');
  assert.equal(find('Whitianga', 'Bay of Plenty'), 'Whitianga (Ōpōtiki District)');
});

test('the name of a region is never taken for a suburb elsewhere', () => {
  all([
    ['Northland', 'région, pas ville : « Northland »'],
    ['Marlborough', 'région, pas ville : « Marlborough »'],
    ['Wairarapa, Wellington', 'région, pas ville : « Wairarapa »'],
    ['Hall, Wairarapa, Wellington', 'ville introuvable : « Hall, Wairarapa, Wellington »'],
    ['Hall, Masterton, Wairarapa, Wellington', 'Masterton (Masterton District)'],
    ['Hall, Selwyn, Canterbury, Lincoln, Selwyn', 'Lincoln (Selwyn District)'],
    ['Town Hall, Marlborough', 'ville introuvable : « Town Hall, Marlborough »'],
  ]);
});

test('an unknown town is refused, even when the venue has the name of a village', () => {
  all([
    ['Blackball, Nowhere', 'ville introuvable : « Blackball, Nowhere »'],
    ['Nationwide', 'ville introuvable : « Nationwide »'],
    ['Blackball, Nowhere, West Coast', 'ville introuvable : « Blackball, Nowhere, West Coast »'],
    ['Blackball, Lincoln', 'plusieurs lieux possibles : « Lincoln »'],
    ['Nowhere, Te Waipounamu', 'ville introuvable : « Nowhere, Te Waipounamu »'],
  ]);
  assert.equal(find('Blackball, Nowhere', 'West Coast'), 'ville introuvable : « Blackball, Nowhere »');
  assert.equal(find('Auckland', 'Otago'), 'région, pas ville : « Auckland »');
  assert.equal(find('Lincoln', 'Atlantide'), 'région inconnue : « Atlantide »');
});

test('a position has the name of its town rather than of a suburb, or of the village where it is', () => {
  assert.equal(new PlaceFinder([place('Wanganui', 'City', '', -39.9, 175), place('Whanganui', 'City', '', -39.9, 175)]).nameAt({ lat: -39.9, lon: 175 }), 'Whanganui');
  assert.equal(new PlaceFinder([place('Bourg', 'Town', '', -39.9, 175), place('Hameau', 'Locality', '', -40, 175)]).nameAt({ lat: -40.01, lon: 175 }), 'Hameau');
  assert.equal(finder.nameAt({ lat: -36.81, lon: 174.7 }), 'Kumeū');
  assert.equal(finder.nameAt({ lat: -43.42, lon: 170.19 }), 'Franz Josef/Waiau');
  assert.equal(finder.nameAt({ lat: -46.9, lon: 168.1 }), null);
});
