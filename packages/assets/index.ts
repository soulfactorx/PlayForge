/** 함께 든 에셋 꾸러미: 물건·건물·적·동물. 처음 쓸 때 불러와 스프라이트 목록에 더한다 (출처: NOTICE.md) */
import { customSprite, registerSprites, type Frame, type SpriteDef } from '@playforge/render';
import raw from './pack.json';

interface Pack {
  sprites: { key: string; cat: string; size: number; ms: number; loop: boolean; palette: (string | null)[]; frames: string[] }[];
  pets: Record<string, { size: number; anims: Record<string, string[]> }>;
}
const pack = raw as unknown as Pack;

export interface AssetInfo {
  key: string;
  name: string;
  cat: string;
}

export const ASSET_CATEGORIES: Record<string, string> = {
  pets: '동물', items: '물건', weapons: '무기', buildings: '건물', enemies: '적', npcs: '마을 사람', objects: '자연물', terrain: '땅', ui: '화면 표시',
};

const NAMES: Record<string, string> = Object.fromEntries(`barn=헛간;blacksmith_idle=대장간;bridge=다리;castle_idle=성;church=교회;crystal_cave_idle=수정 동굴;dungeon_entrance_idle=던전 입구;fountain_splash=분수;house_brick=벽돌집;house_idle=집;house_wood=나무집;inn_idle=여관;lighthouse_idle=등대;market_stall=시장 가판대;ruins=폐허;shop_idle=가게;tent=천막;tower_idle=탑;watchtower_idle=망루;well_idle=우물;windmill_spin=풍차;bat=박쥐;ghost=유령;goblin=고블린;skeleton=해골;slime=슬라임;slime_blue=파란 슬라임;slime_red=빨간 슬라임;merchant=상인;villager=마을 사람;emerald=에메랄드;ruby=루비;sapphire=사파이어;chest=보물 상자;coin=동전;key=열쇠;health_potion=체력 물약;mana_potion=마나 물약;stamina_potion=기력 물약;axe=도끼;bow=활;shield=방패;sword=검;grass_sway=흔들리는 풀;leaf_fall_autumn=가을 낙엽;leaf_fall_green=초록 잎;leaf_fall_red=빨간 잎;leaf_swirl=잎 회오리;rock_crumble=부서지는 바위;rock_idle=바위;sky_cycle=하늘;tree_sway=흔들리는 나무;water_ripple=물결;water_waves=파도;dirt=흙;grass=풀;lava=용암;sand=모래;snow=눈;stone=돌;tree=나무;water=물;wood_floor=나무 바닥;heart_empty=빈 하트;heart_full=가득 찬 하트;heart_half=반 하트;inventory_slot=가방 칸;mana_orb=마나 구슬;weapon_axe=전투 도끼;weapon_axe_chop=도끼 찍기;weapon_bow=긴 활;weapon_bow_shoot=활쏘기;weapon_crossbow=석궁;weapon_dagger=단검;weapon_dagger_stab=단검 찌르기;weapon_epic_staff=영웅 지팡이;weapon_fire_sword=불의 검;weapon_hammer=망치;weapon_ice_sword=얼음 검;weapon_kite_shield=연 방패;weapon_legendary_sword=전설의 검;weapon_lightning_axe=번개 도끼;weapon_mace=철퇴;weapon_mace_swing=철퇴 휘두르기;weapon_orb_pulse=마법 구슬;weapon_poison_dagger=독 단검;weapon_round_shield=둥근 방패;weapon_scythe=낫;weapon_shuriken_spin=표창;weapon_spear=창;weapon_spear_thrust=창 찌르기;weapon_staff=지팡이;weapon_staff_charge=지팡이 충전;weapon_sword=장검;weapon_sword_slash=장검 베기;weapon_tower_shield=큰 방패;weapon_wand=마법봉`
  .split(';').map((s) => s.split('=') as [string, string]));

/** 털 색: 선, 그늘, 기본, 밝은 곳, 주둥이, 무늬 */
const COATS: Record<string, { name: string; coats: Record<string, [string, [string, string, string, string, string, string]]> }> = {
  cat: {
    name: '고양이',
    coats: {
      orange: ['치즈', ['#3a1c14', '#c46a28', '#ec9a48', '#ffc070', '#fff0dc', '#d87c34']],
      black: ['까망', ['#14121c', '#26233a', '#3c3854', '#5a5678', '#6a6688', '#3c3854']],
      white: ['하양', ['#4a4458', '#b8b4c8', '#e8e4ee', '#ffffff', '#ffd8d8', '#e8e4ee']],
      calico: ['삼색', ['#3a2420', '#b8a698', '#f0e6da', '#ffffff', '#ffe0d8', '#d8782c']],
    },
  },
  dog: {
    name: '강아지',
    coats: {
      shiba: ['시바', ['#3a2014', '#b06a34', '#e0a050', '#f4c478', '#fff4e4', '#e0a050']],
      brown: ['갈색', ['#241410', '#5a3420', '#8a5434', '#b07848', '#d8b088', '#7a4628']],
      spotted: ['바둑이', ['#2a2430', '#a8a4b0', '#eeeaf0', '#ffffff', '#ffffff', '#4a4454']],
    },
  },
  pig: {
    name: '돼지',
    coats: {
      pink: ['분홍', ['#5a2438', '#d87890', '#f4a4b4', '#ffc8d0', '#e88ca0', '#f4a4b4']],
      boar: ['멧돼지', ['#1e1614', '#44322a', '#6a4e3e', '#8c6c54', '#b09078', '#5a4034']],
    },
  },
  fox: {
    name: '여우',
    coats: {
      red: ['붉은 여우', ['#2c1418', '#a83c1c', '#e0682c', '#f89048', '#fff0e0', '#e0682c']],
      arctic: ['흰 여우', ['#3a4460', '#a4b4d0', '#dce8f6', '#ffffff', '#ffffff', '#dce8f6']],
      spirit: ['푸른 영혼 여우', ['#141c4a', '#2c54b0', '#4c90e8', '#8cd0ff', '#e0f8ff', '#3c74d0']],
    },
  },
};

function unpack(b64: string, size: number): Frame {
  const bin = atob(b64);
  const px = new Uint8Array(size * size);
  let at = 0;
  for (let i = 0; i + 1 < bin.length; i += 2) {
    const n = bin.charCodeAt(i + 1);
    px.fill(bin.charCodeAt(i), at, at + n);
    at += n;
  }
  return px;
}
function mirror(f: Frame, n: number): Frame {
  const o = new Uint8Array(f.length);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) o[y * n + x] = f[y * n + n - 1 - x]!;
  return o;
}

let list: AssetInfo[] | null = null;

/** 스프라이트로 등록하고 목록을 돌려준다 (여러 번 불러도 한 번만) */
export function registerPack(): AssetInfo[] {
  if (list) return list;
  const defs: Record<string, SpriteDef> = {};
  const out: AssetInfo[] = [];
  for (const [id, pet] of Object.entries(pack.pets)) {
    const look = COATS[id]!;
    const anims: Record<string, Frame[]> = {};
    for (const [k, fs] of Object.entries(pet.anims)) anims[k] = fs.map((f) => unpack(f, pet.size));
    for (const k of Object.keys(pet.anims)) if (k.endsWith('_right')) anims[k.replace('_right', '_left')] = anims[k]!.map((f) => mirror(f, pet.size));
    for (const [coat, [name, colors]] of Object.entries(look.coats)) {
      const key = `pet/${id}_${coat}`;
      defs[key] = customSprite({ size: pet.size, palette: [null, ...colors], frames: anims['idle_down']!, frameMs: 300, shadow: true, anims, animMs: { idle: 300, walk: 100, run: 70 } });
      out.push({ key, name: `${look.name} (${name})`, cat: 'pets' });
    }
  }
  for (const s of pack.sprites) {
    const id = s.key.slice(5);
    defs[s.key] = customSprite({ size: s.size, palette: s.palette, frames: s.frames.map((f) => unpack(f, s.size)), frameMs: s.ms, shadow: s.cat === 'enemies' || s.cat === 'npcs' });
    const state = /_(hit|death)$/.exec(id);
    const base = NAMES[id.replace(/_(hit|death)$/, '')] ?? id;
    out.push({ key: s.key, name: state ? `${base} (${state[1] === 'hit' ? '맞음' : '쓰러짐'})` : base, cat: s.cat });
  }
  registerSprites(defs);
  list = out;
  return out;
}
