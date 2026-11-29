/** 기본 프리셋 (게임 속 인물 포함) */
import type { Recipe, Slot } from './types.js';

type P = Partial<Record<Slot, string | null>>;
type C = Recipe['colors']['slots'];
const r = (parts: P, skin: string, hair: string, eye: string, slots?: C): Recipe => ({
  parts: { body: 'body.base', eyes: 'eyes.shine', brows: 'brows.thin', mouth: 'mouth.neutral', ...parts },
  colors: { skin, hair, eye, ...(slots ? { slots } : {}) },
});

export interface Preset {
  id: string;
  name: string;
  tags: string[];
  recipe: Recipe;
}

export const PRESETS: Preset[] = [
  { id: 'hero', name: '모험가 (주인공)', tags: ['판타지', '모험가'], recipe: r({ hair: 'hair.spiky', top: 'top.tunic', bottom: 'bottom.pants', shoes: 'shoes.boots', back: 'back.cape', weapon: 'weapon.sword', mouth: 'mouth.smile' }, '#f2c79a', '#e8903a', '#2a2233', { top: { p: '#c8403c', a: '#f4f0e8' }, bottom: { p: '#6b4a32' }, back: { p: '#3e6ec8' } }) },
  { id: 'knight', name: '기사', tags: ['판타지', '기사'], recipe: r({ hair: 'hair.short', hat: 'hat.helmet', top: 'top.armor', bottom: 'bottom.pants', shoes: 'shoes.greaves', weapon: 'weapon.sword', offhand: 'offhand.shield', brows: 'brows.thick' }, '#f2c79a', '#6b4a32', '#2a2233') },
  { id: 'mage', name: '마법사', tags: ['판타지', '마법사'], recipe: r({ hair: 'hair.long', hat: 'hat.wizard', top: 'top.robe', shoes: 'shoes.shoes', weapon: 'weapon.staff', eyes: 'eyes.round', cheek: 'cheek.blush' }, '#f7d7b5', '#e8e0f0', '#3e6ec8', { top: { p: '#8a4ab0' }, hat: { p: '#8a4ab0' } }) },
  { id: 'archer', name: '궁수', tags: ['판타지', '궁수'], recipe: r({ hair: 'hair.ponytail', ears: 'ears.elf', top: 'top.vest', bottom: 'bottom.pants', shoes: 'shoes.boots', back: 'back.quiver', weapon: 'weapon.bow', eyes: 'eyes.sharp.lash' }, '#f7d7b5', '#f2d45c', '#62a84e', { top: { p: '#2f6b3a', q: '#a8774b' }, bottom: { p: '#6b4a32' } }) },
  { id: 'rogue', name: '도적', tags: ['판타지', '도적'], recipe: r({ hair: 'hair.short', hat: 'hat.hood', face: 'face.mask', top: 'top.ninja', bottom: 'bottom.pants', shoes: 'shoes.boots', weapon: 'weapon.dagger', eyes: 'eyes.sharp' }, '#e0a878', '#2a2233', '#2a2233', { hat: { p: '#2a2233' }, top: { q: '#3a3548', p: '#6b4a32' }, bottom: { p: '#2a2233' } }) },
  { id: 'ninja', name: '닌자', tags: ['동양', '닌자'], recipe: r({ hair: 'hair.ponytail', hat: 'hat.headband', face: 'face.mask', top: 'top.ninja', bottom: 'bottom.pants', shoes: 'shoes.sandals', weapon: 'weapon.katana', eyes: 'eyes.sharp', brows: 'brows.angry' }, '#f2c79a', '#2a2233', '#2a2233', { bottom: { p: '#2a2233' } }) },
  { id: 'king', name: '왕', tags: ['판타지', '왕족'], recipe: r({ hair: 'hair.short', hat: 'hat.crown', beard: 'beard.full', top: 'top.royal', shoes: 'shoes.shoes', back: 'back.cape', weapon: 'weapon.staff', brows: 'brows.thick' }, '#f2c79a', '#e8903a', '#2a2233', { back: { p: '#8a4ab0' }, weapon: { a: '#c8403c' } }) },
  { id: 'princess', name: '공주', tags: ['판타지', '왕족', '여성스러운'], recipe: r({ hair: 'hair.hime', hat: 'hat.crown', top: 'top.dress', shoes: 'shoes.heels', neck: 'neck.necklace', offhand: 'offhand.flower', eyes: 'eyes.round.lash', cheek: 'cheek.blush', mouth: 'mouth.smile' }, '#f7d7b5', '#f2d45c', '#3e6ec8', { top: { p: '#f08ca0', a: '#f4f0e8' } }) },
  { id: 'barista', name: '바리스타', tags: ['카페', '현대'], recipe: r({ hair: 'hair.short', hat: 'hat.cap', top: 'top.apron', bottom: 'bottom.pants', shoes: 'shoes.shoes', neck: 'neck.bowtie', offhand: 'offhand.cup', mouth: 'mouth.smile' }, '#f2c79a', '#2a2233', '#2a2233', { bottom: { p: '#2a2233' }, top: { p: '#f4f0e8', a: '#6b4a32' } }) },
  { id: 'customer', name: '손님', tags: ['현대', '기본'], recipe: r({ hair: 'hair.short', top: 'top.tunic', bottom: 'bottom.pants', shoes: 'shoes.shoes' }, '#f2c79a', '#6b4a32', '#2a2233', { top: { p: '#3e6ec8', a: '#55536a' } }) },
  { id: 'customer_b', name: '손님 2', tags: ['현대', '기본'], recipe: r({ hair: 'hair.bob', top: 'top.shirt', bottom: 'bottom.skirt', shoes: 'shoes.sneakers', eyes: 'eyes.happy', cheek: 'cheek.blush' }, '#f7d7b5', '#2a2233', '#2a2233', { top: { p: '#e8903a' }, bottom: { p: '#c8403c' } }) },
  { id: 'peasant', name: '농부', tags: ['시골', '농부'], recipe: r({ hair: 'hair.short', hat: 'hat.straw', top: 'top.tunic', bottom: 'bottom.pants', shoes: 'shoes.boots', weapon: 'weapon.hoe', cheek: 'cheek.freckles' }, '#e0a878', '#6b4a32', '#2a2233', { top: { p: '#62a84e', a: '#6b4a32' }, bottom: { p: '#6b4a32' } }) },
  { id: 'merchant', name: '상인', tags: ['상인'], recipe: r({ hair: 'hair.ponytail', top: 'top.coat', bottom: 'bottom.pants', shoes: 'shoes.shoes', offhand: 'offhand.book', face: 'face.glasses.round', mouth: 'mouth.smile' }, '#f2c79a', '#2a2233', '#2a2233', { top: { p: '#e8903a', a: '#f2d45c' }, bottom: { p: '#6b4a32' } }) },
  { id: 'scholar', name: '학자', tags: ['학자'], recipe: r({ hair: 'hair.short', hat: 'hat.hood', top: 'top.robe', shoes: 'shoes.shoes', offhand: 'offhand.book', eyes: 'eyes.dot', beard: 'beard.full' }, '#f2c79a', '#9a98a6', '#2a2233', { hat: { p: '#3e6ec8' }, offhand: { p: '#8a4ab0' } }) },
  { id: 'lord', name: '영주', tags: ['귀족'], recipe: r({ hair: 'hair.sidepart', top: 'top.coat', bottom: 'bottom.pants', shoes: 'shoes.boots', back: 'back.cape', neck: 'neck.ruff', beard: 'beard.mustache' }, '#f2c79a', '#6b4a32', '#2a2233', { top: { p: '#8a4ab0' }, bottom: { p: '#2a2233' }, back: { p: '#2f6b3a' } }) },
  { id: 'pirate', name: '해적', tags: ['해적'], recipe: r({ hair: 'hair.long', hat: 'hat.bandana', face: 'face.eyepatch', beard: 'beard.full', top: 'top.vest', bottom: 'bottom.striped', shoes: 'shoes.boots', weapon: 'weapon.katana', mouth: 'mouth.grin' }, '#e0a878', '#2a2233', '#2a2233', { top: { p: '#2a2233', q: '#f4f0e8' }, weapon: { p: '#6b4a32' } }) },
  { id: 'catgirl', name: '고양이 소녀', tags: ['동물', '귀여운'], recipe: r({ hair: 'hair.twintails', ears: 'ears.cat', tail: 'tail.cat', top: 'top.sailor', bottom: 'bottom.skirt', shoes: 'shoes.sneakers', eyes: 'eyes.round.lash', mouth: 'mouth.cat', cheek: 'cheek.blush' }, '#f7d7b5', '#a8774b', '#62a84e') },
  { id: 'demon', name: '악마', tags: ['판타지', '악마'], recipe: r({ hair: 'hair.spiky', ears: 'ears.horns', back: 'back.wings.bat', tail: 'tail.devil', top: 'top.suit', bottom: 'bottom.pants', shoes: 'shoes.shoes', mouth: 'mouth.fang', eyes: 'eyes.sharp', brows: 'brows.angry' }, '#c9b8f0', '#2a2233', '#c8403c') },
  { id: 'angel', name: '천사', tags: ['판타지', '천사'], recipe: r({ hair: 'hair.long', ears: 'ears.halo', back: 'back.wings.angel', top: 'top.robe', shoes: 'shoes.sandals', weapon: 'weapon.wand', eyes: 'eyes.closed', mouth: 'mouth.smile' }, '#f7d7b5', '#f2d45c', '#3e6ec8', { top: { p: '#f4f0e8', a: '#f2d45c' } }) },
  { id: 'fighter', name: '격투가', tags: ['격투가', '동양'], recipe: r({ hair: 'hair.buzz', hat: 'hat.headband', top: 'top.gi', bottom: 'bottom.pants', shoes: 'shoes.sandals', hands: 'hands.wraps', brows: 'brows.angry', cheek: 'cheek.scar' }, '#e0a878', '#2a2233', '#2a2233', { bottom: { p: '#f4f0e8' } }) },
  { id: 'chef', name: '요리사', tags: ['요리사', '카페'], recipe: r({ hair: 'hair.short', hat: 'hat.chef', top: 'top.apron', bottom: 'bottom.pants', shoes: 'shoes.shoes', weapon: 'weapon.ladle', beard: 'beard.mustache' }, '#f2c79a', '#6b4a32', '#2a2233', { top: { p: '#f4f0e8', a: '#f4f0e8' }, bottom: { p: '#2a2233' } }) },
  { id: 'miner', name: '광부', tags: ['광부'], recipe: r({ hair: 'hair.short', hat: 'hat.cap', top: 'top.tank', bottom: 'bottom.pants', shoes: 'shoes.boots', weapon: 'weapon.pickaxe', offhand: 'offhand.lantern', hands: 'hands.gloves', beard: 'beard.stubble' }, '#e0a878', '#6b4a32', '#2a2233', { hat: { p: '#f2d45c' }, bottom: { p: '#3e6ec8' } }) },
];

export const getPreset = (id: string): Preset | undefined => PRESETS.find((p) => p.id === id);
