# US places for service-area pages

`us-places.json` lists US cities and towns with at least 2,000 people, one per line:
`[name, state, latitude, longitude, population, town]`, where town is 1 when the name is also a
USPS mailing city (so census-only areas such as Martha Lake, WA are not offered as nearby towns). `src/service-area.js` reads it to find the
towns near a partner's office and the large city its metro area is named after, so every
Farmhouse site gets a "Cities we serve" page and one page per city.

Source: GeoNames (https://www.geonames.org/), via the `all-the-cities` npm package 3.1.0
(cities with 1,000+ people). GeoNames data is licensed under Creative Commons Attribution 4.0.
Population figures are GeoNames' and can be years old; pages never show them.
The town flag comes from the USPS city names in the `zipcodes` npm package 8.0.0 (BSD license).
