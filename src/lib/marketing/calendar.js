import { certificates } from "../blog/shared.js";
import { juniorLevels } from "../learning/juniors.js";
import { scenes } from "./targeting.js";
import { periods } from "./control.js";

const locations = [
  ["Andalucía", "Málaga", "Sevilla", "Granada", "Córdoba"],
  ["Comunidad de Madrid", "Madrid", "Alcalá de Henares", "Getafe"],
  ["Cataluña", "Barcelona", "Girona", "Tarragona", "Lleida"],
  ["Galicia", "Vigo", "A Coruña", "Santiago de Compostela"],
  ["Comunitat Valenciana", "Valencia", "Alicante", "Castellón de la Plana"],
  ["Canarias", "Las Palmas de Gran Canaria", "Santa Cruz de Tenerife", "Arrecife"],
  ["País Vasco", "Bilbao", "Donostia", "Vitoria-Gasteiz"],
  ["Castilla y León", "Valladolid", "Salamanca", "Burgos", "León"],
  ["Región de Murcia", "Murcia", "Cartagena", "Lorca"],
  ["Illes Balears", "Palma", "Eivissa", "Maó"],
  ["Aragón", "Zaragoza", "Huesca", "Teruel"],
  ["Asturias", "Oviedo", "Gijón", "Avilés"],
  ["Castilla-La Mancha", "Toledo", "Albacete", "Cuenca", "Ciudad Real"],
  ["Navarra", "Pamplona", "Tudela", "Estella"],
  ["Cantabria", "Santander", "Torrelavega", "Castro-Urdiales"],
  ["Extremadura", "Cáceres", "Badajoz", "Mérida"],
  ["La Rioja", "Logroño", "Calahorra", "Haro"],
  ["Ceuta", "Ceuta"],
  ["Melilla", "Melilla"],
];

const topics = [
  ["Gramática", "Grammar challenge"],
  ["Adivinanza para familias y docentes", "Juniors picture quiz"],
  ["Reto de cinco segundos", "Five-second quiz"],
  ["Errores habituales de hispanohablantes", "Common mistakes"],
  ["Vocabulario avanzado", "Vocabulary challenge"],
  ["Reto de cinco segundos", "Five-second quiz"],
  ["Consejo de examen y práctica gratuita", "Exam tip and free practice"],
];

export function slot(settings, now) {
  const { day, weekday, week } = periods(now);
  const index = weekday - 1;
  // Calendar dates, not elapsed local hours, keep the rotation stable across DST.
  const weeks = Math.floor(Date.parse(week) / 604800000);
  const juniors = Object.values(juniorLevels);
  const adults = [certificates.a2, certificates.b1, certificates.b2, certificates.c1];
  const focus =
    settings.focus ||
    [
      certificates.b1,
      juniors[weeks % 3],
      certificates.b2,
      adults[weeks % 4],
      certificates.c1,
      certificates.a2,
      adults[(weeks + 2) % 4],
    ][index];
  const design = [
    "quiz",
    Object.keys(scenes)[(weeks + Math.floor(weeks / 3)) % 3],
    "reel",
    "fix",
    "quiz",
    "reel",
    "quiz",
  ][index];
  const cityIndex = Math.floor(Date.parse(day) / 86400000);
  const [region, ...cities] = settings.city
    ? ["", settings.city]
    : locations[cityIndex % locations.length];
  const city = cities[Math.floor(cityIndex / locations.length) % cities.length];
  const [es, en] = topics[index];
  return { day, weekday, focus, design, region, city, es, en };
}

export function calendar(settings, now) {
  const { week } = periods(now);
  const monday = Date.parse(week + "T12:00:00Z");
  return Array.from({ length: 7 }, (_, i) => slot(settings, monday + i * 86400000));
}
