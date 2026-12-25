/** pixelfx 효과의 한국어 이름과 분류 이름 */

export const VFX_CATEGORY_KO: Record<string, string> = {
  moves: '기술 (동작 포함)', fire: '불', explosions: '폭발', water: '물', ice: '얼음', lightning: '번개', scifi: 'SF',
  melee: '근접 공격', impacts: '타격', projectiles: '발사체', spawn: '등장·퇴장', arcane: '비전 마법', holy: '신성',
  shadow: '어둠', status: '상태 이상', nature: '자연', weather: '날씨', ui: 'UI·보상', pickups: '획득물',
  transitions: '화면 전환', critters: '작은 생물', ambient: '주변 분위기', smoke: '연기·먼지', wind: '바람',
};

const N = `arcane/arcane-beam=비전 광선;arcane/arcane-missiles=비전 화살;arcane/arcane-orb=비전 구슬;arcane/blink-in=순간이동 (도착);arcane/blink-out=순간이동 (출발);arcane/magic-circle-cast=마법진 시전;arcane/mana-burst=마나 폭발;arcane/portal=포털;arcane/rune-circle=룬 원;arcane/spell-charge=주문 모으기;arcane/star-fall=별똥 마법;arcane/time-stop=시간 정지;
critters/bat=박쥐;critters/bird=새;critters/butterfly=나비;critters/eyeball=눈알;critters/fish-school=물고기 떼;critters/flying-skull=나는 해골;critters/frog=개구리;critters/ghost=유령;critters/jellyfish=해파리;critters/slime=슬라임;critters/snake=뱀;critters/wisp=도깨비불;
explosions/barrel-explosion=통 폭발;explosions/big-explosion=큰 폭발;explosions/cartoon-pow=만화 펑!;explosions/dirt-explosion=흙 폭발;explosions/firework-burst=불꽃놀이;explosions/firework-rocket=불꽃놀이 로켓;explosions/grenade=수류탄;explosions/implosion=안으로 폭발;explosions/nuke=핵폭발;explosions/plasma-explosion=플라즈마 폭발;explosions/small-explosion=폭발;explosions/smoke-bomb=연막탄;
fire/brazier=화로;fire/campfire=모닥불;fire/candle=촛불;fire/fire-breath=불 숨결;fire/fire-ring=불의 고리;fire/fire-tornado=불 회오리;fire/fireball=화염구;fire/flame-pillar=불기둥;fire/flamethrower=화염 방사;fire/meteor=운석;fire/spirit-flame=영혼의 불;fire/torch=횃불;
holy/blessing=축복;holy/divine-shield=신성 방패;holy/feather-burst=깃털 흩날림;holy/halo=후광;holy/heal-aoe=치유의 원;holy/heal=치유;holy/holy-pillar=빛의 기둥;holy/resurrection=부활;holy/smite=심판;holy/sunburst=햇살 폭발;
ice/blizzard-vortex=눈보라 소용돌이;ice/freeze=얼리기;ice/frost-breath=서리 숨결;ice/frost-nova=서리 폭발;ice/ice-crystal=얼음 결정;ice/ice-lance=얼음 창;ice/ice-shatter=얼음 깨짐;ice/ice-spikes=얼음 가시;ice/icicle-fall=고드름 낙하;ice/snowflake-burst=눈송이 폭발;
impacts/blunt-hit=둔기 타격;impacts/bullet-impact=총알 착탄;impacts/crit-hit=치명타;impacts/ground-slam=땅 내려치기;impacts/heavy-landing=묵직한 착지;impacts/hit-flash=타격 번쩍;impacts/hit-spark=타격 불꽃;impacts/impact-frame=임팩트 프레임;impacts/parry=받아치기;impacts/ricochet=튕겨 나감;impacts/shield-block=방패 막기;
lightning/ball-lightning=구전;lightning/chain-lightning=연쇄 번개;lightning/charge-up=전기 모으기;lightning/electrified=감전;lightning/lightning-strike=낙뢰;lightning/plasma-ball=플라즈마 구;lightning/spark-arc=전기 아크;lightning/storm-cloud=뇌운;lightning/tesla-coil=테슬라 코일;lightning/thunderclap=천둥;lightning/zap-hit=전기 타격;
melee/claw-swipe=할퀴기;melee/dagger-flurry=단검 난도질;melee/double-slash=이연 베기;melee/hammer-smash=망치 내려치기;melee/heavy-cleave=내리찍기;melee/scythe-reap=낫 베기;melee/spear-sweep=창 휘두르기;melee/spin-slash=회전 베기;melee/sword-slash=검 베기;melee/thrust=찌르기;melee/uppercut=올려치기;melee/whip-crack=채찍;
moves/arrow-shot=활쏘기;moves/dash-strike=돌진 베기;moves/earth-stomp=땅 구르기;moves/fireball-throw=화염구 던지기;moves/ground-pound=땅 찍기;moves/holy-smite=신성 일격;moves/ice-lance-throw=얼음 창 던지기;moves/lightning-call=번개 부르기;moves/meteor-call=운석 부르기;moves/pistol-shots=권총 사격;moves/rocket-launcher=로켓 발사;moves/sword-combo=검 연속 베기;
nature/acid-splash=산성 튀김;nature/boulder=바위;nature/earth-spike=땅 가시;nature/healing-bloom=치유의 꽃;nature/leaf-storm=나뭇잎 폭풍;nature/poison-cloud=독구름;nature/quake=지진;nature/root-snare=뿌리 속박;nature/spore-burst=포자 폭발;nature/thorns=가시덩굴;nature/tornado=회오리바람;nature/toxic-puddle=독 웅덩이;nature/vine-whip=덩굴 채찍;
pickups/chest-open=상자 열기;pickups/coin-spin=도는 동전;pickups/collect-burst=획득 반짝;pickups/crystal-shard=수정 조각;pickups/gem-spin=도는 보석;pickups/heart-pickup=하트;pickups/key-glint=반짝이는 열쇠;pickups/loot-beam=전리품 빛;pickups/potion=물약;pickups/power-star=파워 별;pickups/xp-orb=경험치 구슬;
projectiles/arrow=화살;projectiles/bullet-tracer=예광탄;projectiles/cannonball=대포알;projectiles/energy-disc=에너지 원반;projectiles/flare=신호탄;projectiles/homing-missile=유도 미사일;projectiles/laser-bolt=레이저;projectiles/magic-missile=마법 화살;projectiles/muzzle-pistol=권총 총구;projectiles/muzzle-shotgun=산탄총 총구;projectiles/muzzle-smg=기관단총 총구;projectiles/plasma-shot=플라즈마탄;projectiles/rocket=로켓;
scifi/emp-blast=EMP 폭발;scifi/energy-core=에너지 코어;scifi/force-field=방어막;scifi/glitch=글리치;scifi/hologram=홀로그램;scifi/jetpack=제트팩;scifi/laser-grid=레이저 격자;scifi/scanner=스캐너;scifi/teleporter-pad=순간이동 패드;scifi/tractor-beam=견인 광선;scifi/warp-in=워프 도착;scifi/warp-out=워프 출발;
shadow/black-hole=블랙홀;shadow/curse=저주;shadow/dark-explosion=어둠 폭발;shadow/eclipse=일식;shadow/grasping-hands=붙잡는 손;shadow/hex-sigil=저주 문양;shadow/life-steal=생명력 흡수;shadow/necro-skulls=해골 소환;shadow/shadow-flames=어둠의 불;shadow/shadow-tendrils=어둠 촉수;shadow/soul-drain=영혼 흡수;shadow/void-orb=공허 구슬;
spawn/coin-drop=동전 떨어짐;spawn/disintegrate=분해;spawn/dissolve-burn=타서 사라짐;spawn/egg-hatch=알 깨기;spawn/poof=펑 (등장);spawn/respawn-beam=부활 빛줄기;spawn/shatter-death=부서져 사라짐;spawn/soul-rise=영혼 승천;spawn/spawn-portal=소환문;spawn/summon-rise=땅에서 소환;
status/bleeding=출혈;status/burning=화상;status/charmed=매혹;status/confused=혼란;status/cursed=저주받음;status/frozen=빙결;status/haste=가속;status/petrified=석화;status/poisoned=중독;status/rage=분노;status/sleep=수면;status/slowed=감속;status/stunned=기절;
transitions/blinds=블라인드;transitions/burn-away=불타 사라짐;transitions/crt-off=CRT 꺼짐;transitions/diamond-wipe=마름모 전환;transitions/glitch-wipe=글리치 전환;transitions/iris=조리개;transitions/pixel-dissolve=픽셀 흩어짐;transitions/shatter-wipe=유리 깨짐 전환;transitions/slash-wipe=베기 전환;transitions/star-iris=별 조리개;
ui/achievement=업적 달성;ui/coin-collect=동전 획득;ui/combo-counter=콤보;ui/confetti=꽃가루;ui/countdown=카운트다운;ui/crit-number=치명타 숫자;ui/damage-number=피해 숫자;ui/exclamation=느낌표;ui/health-bar-hit=체력 감소;ui/heart-lost=하트 잃음;ui/level-up=레벨 업;ui/quest-complete=임무 완료;
water/bubbles=거품;water/drip=물방울;water/fountain=분수;water/geyser=간헐천;water/rain-splash=빗방울 튐;water/ripples=물결;water/splash=첨벙;water/water-jet=물줄기;water/water-orb=물 구슬;water/waterfall=폭포;water/wave-crash=파도;water/whirlpool=소용돌이;
weather/aurora=오로라;weather/blizzard=눈보라;weather/cherry-blossoms=벚꽃;weather/clouds=구름;weather/falling-leaves=낙엽;weather/fireflies=반딧불;weather/fog=안개;weather/god-rays=빛내림;weather/rain=비;weather/shooting-stars=별똥별;weather/snow=눈;weather/storm=폭풍`;

export const VFX_NAME_KO: Record<string, string> = Object.fromEntries(
  N.split(';').map((s) => s.trim()).filter(Boolean).map((s) => s.split('=') as [string, string]),
);
