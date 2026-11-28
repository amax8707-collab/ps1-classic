function hZombieCity(x, z) {
	const edge = Math.max(Math.abs(x), Math.abs(z));
	return (vn(x / 34 + 17, z / 34 - 23) - 0.5) * 0.28
		+ (vn(x / 11 - 7, z / 11 + 13) - 0.5) * 0.08
		+ ss(138, 150, edge) * 2.5;
}

(function installZombieMode() {
	const MODE = 'z';
	const MAP = 'zcity';
	const NAV_MIN = -144;
	const NAV_STEP = 4;
	const NAV_SIZE = 73;
	const NAV_COUNT = NAV_SIZE * NAV_SIZE;
	const NAV_DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
	const ZOMBIE_SPAWNS = [
		[-75, -90], [75, -90], [-75, 90], [75, 90],
		[-75, -25], [75, 25], [-25, 75], [25, -75],
		[-136, -136], [-136, 136], [136, -136], [136, 136],
		[-136, 0], [136, 0], [0, -136], [0, 136],
		[-136, -65], [-136, 65], [136, -65], [136, 65],
		[-65, -136], [65, -136], [-65, 136], [65, 136]
	];
	for (const x of [-125, -75, -25, 25, 75, 125]) {
		for (const z of [-125, -75, -25, 25, 75, 125]) ZOMBIE_SPAWNS.push([x, z]);
	}
	const material = {
		skin: new THREE.MeshLambertMaterial({ color: 0x64705b }),
		darkSkin: new THREE.MeshLambertMaterial({ color: 0x3c4539 }),
		coat: new THREE.MeshLambertMaterial({ color: 0x454b4d }),
		coatLight: new THREE.MeshLambertMaterial({ color: 0x73736a }),
		pants: new THREE.MeshLambertMaterial({ color: 0x333a39 }),
		eyes: new THREE.MeshBasicMaterial({ color: 0xc23420 })
	};
	const actors = new Map();
	let zombies = [];
	let state = createState();
	let navOpen = null;
	let navTimer = 0;
	let hudTimer = 0;
	let hud;

	function createState() {
		return { wave: 0, queue: 0, intermission: 2, spawnTimer: 0, syncTimer: 0, nextId: 1, kills: {}, shots: {} };
	}

	function makeZombie(id, x, z, health) {
		const root = new THREE.Group();
		const part = (w, h, d, px, py, pz, mat) => {
			const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
			mesh.position.set(px, py, pz);
			root.add(mesh);
			return mesh;
		};
		const limb = (px, py, mat) => {
			const pivot = new THREE.Group();
			pivot.position.set(px, py, 0);
			pivot.add(new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.82, 0.27), mat));
			pivot.children[0].position.y = -0.39;
			root.add(pivot);
			return pivot;
		};
		part(0.65, 0.88, 0.42, 0, 1.25, 0, material.coat);
		part(0.72, 0.18, 0.45, 0, 1.63, 0, material.coatLight);
		part(0.4, 0.44, 0.38, 0, 1.98, 0.02, material.skin);
		part(0.3, 0.08, 0.1, 0, 2.01, 0.22, material.darkSkin);
		part(0.07, 0.055, 0.035, -0.1, 2.08, 0.22, material.eyes);
		part(0.07, 0.055, 0.035, 0.1, 2.08, 0.22, material.eyes);
		const arms = [limb(-0.43, 1.63, material.skin), limb(0.43, 1.63, material.darkSkin)];
		const legs = [limb(-0.18, 0.83, material.pants), limb(0.18, 0.83, material.pants)];
		part(0.23, 0.16, 0.36, -0.18, 0.05, 0.09, material.coat);
		part(0.23, 0.16, 0.36, 0.18, 0.05, 0.09, material.coat);
		root.position.set(x, hAt(x, z), z);
		root.rotation.y = Math.atan2(P.x - x, P.z - z);
		root.userData = { arms, legs, phase: (id * 1.73) % 6.28 };
		scene.add(root);
		return { id, x, z, destX: x, destZ: z, hp: health, mesh: root, cooldown: 0, target: 0, speed: 2, phase: root.userData.phase };
	}

	function removeZombie(zombie) {
		if (zombie.mesh) scene.remove(zombie.mesh);
		actors.delete(zombie.id);
	}

	function clearZombies() {
		for (const zombie of zombies) removeZombie(zombie);
		zombies = [];
	}

	function cityBuilder() {
		const asphalt = 0x5b6265;
		const sidewalk = 0x858b8e;
		const snow = 0xdce5e8;
		const roadPositions = [-125, -75, -25, 25, 75, 125];

		for (const p of roadPositions) {
			box(p, hAt(p, 0) - 0.07, 0, 12, 0.14, 300, asphalt, false);
			box(0, hAt(0, p) - 0.07, p, 300, 0.14, 12, asphalt, false);
			for (const side of [-1, 1]) {
				box(p + side * 7.3, hAt(p + side * 7.3, 0) - 0.02, 0, 2.1, 0.08, 300, sidewalk, false);
				box(0, hAt(0, p + side * 7.3) - 0.02, p + side * 7.3, 300, 0.08, 2.1, sidewalk, false);
			}
		}

		const centers = [-100, -50, 50, 100];
		const colors = [0x555d61, 0x69645c, 0x50575b, 0x666b6b];
		let index = 0;
		for (const x of centers) {
			for (const z of centers) {
				const w = 29 + (index % 3) * 2;
				const d = 28 + (index % 2) * 4;
				const height = 8 + (index * 7 % 13);
				const y = hAt(x, z);
				const color = colors[index % colors.length];
				box(x, y, z, w, height, d, color, true);
				box(x, y + height, z, w + 0.5, 0.28, d + 0.5, snow, false);
				box(x + (index % 2 ? 5 : -5), y + height + 0.28, z - 2, w * 0.34, 0.12, d * 0.28, 0x8e9697, false);

				for (let n = -1; n <= 1; n++) {
					const wx = x + n * 6;
					const wz = z + n * 6;
					const wy = y + 2.5 + (index % 2) * 1.3;
					box(wx, wy, z + d / 2 + 0.025, 2.1, 1.5, 0.05, 0x253139, false);
					box(wx, wy, z - d / 2 - 0.025, 2.1, 1.5, 0.05, 0x253139, false);
					box(x + w / 2 + 0.025, wy, wz, 0.05, 1.5, 2.1, 0x253139, false);
					box(x - w / 2 - 0.025, wy, wz, 0.05, 1.5, 2.1, 0x253139, false);
				}

				if (index % 3 === 0) {
					box(x + w / 2 - 2, y + height * 0.55, z, 0.7, height * 0.9, d * 0.72, color, true);
					box(x + w / 2 - 2, y + height * 0.55 + height * 0.45, z, 0.9, 0.2, d * 0.74, snow, false);
				}
				index++;
			}
		}

		const car = (x, z, rot, color) => {
			const y = hAt(x, z);
			const body = box(x, y, z, 5.2, 1.25, 2.6, color, true);
			body.rotation.y = rot;
			const cabin = box(x - Math.sin(rot) * 0.2, y + 1.25, z - Math.cos(rot) * 0.2, 2.7, 0.85, 2.15, 0x37434a, false);
			cabin.rotation.y = rot;
			box(x, y + 2.1, z, 5.4, 0.12, 2.8, snow, false);
		};
		car(-25, -56, 0.08, 0x756f64);
		car(75, 19, -0.22, 0x535f64);
		car(25, 105, 1.3, 0x6c4a3c);
		car(-125, 45, -1.5, 0x50585b);

		for (let i = -2; i <= 2; i++) {
			const x = i * 22;
			const y = hAt(x, 0);
			box(x, y, 0, 0.45, 4.8, 0.45, 0x485156, true);
			box(x, y + 4.8, 1.1, 2.7, 0.22, 0.22, 0x485156, false);
			box(x + 1.8, y + 4.6, 1.1, 0.7, 0.16, 0.7, 0xd6cda7, false);
		}

		const rubble = [
			[-25, 22, 6, 2, 0x676863], [25, -48, 4, 6, 0x77756c],
			[-75, 25, 7, 2, 0x696c6d], [75, -105, 3, 7, 0x716c63],
			[125, -26, 6, 3, 0x65696a], [-125, -70, 5, 4, 0x76736b]
		];
		for (const [x, z, w, d, color] of rubble) {
			const y = hAt(x, z);
			box(x, y, z, w, 0.9, d, color, true);
			box(x - 1, y + 0.9, z + 0.5, w * 0.5, 0.35, d * 0.45, snow, false);
		}

		box(0, hAt(0, 0), 0, 17, 0.16, 17, 0x626968, false);
		box(0, hAt(0, 0) + 0.18, 0, 1.2, 2.2, 1.2, 0x626968, true);
		box(0, hAt(0, 0) + 2.38, 0, 2.2, 0.18, 2.2, snow, false);
	}

	function buildCity() {
		const previous = {
			map: MAPK, size: HW, group: CG, solids: [...solids], circ: [...circ],
			houses: [...HOUSES], ladders: [...LAD], rooms: [...ROOMS]
		};
		MAPK = MAP;
		HW = 150;
		CG = new THREE.Group();
		solids.length = circ.length = HOUSES.length = LAD.length = ROOMS.length = 0;
		cityBuilder();
		tunnels(MAP);
		const q = HW;
		const wall = 4;
		solids.push([-q, q, -q, -q + wall, 99], [-q, q, q - wall, q, 99],
			[-q, -q + wall, -q, q, 99], [q - wall, q, -q, q, 99]);
		MP[MAP] = { g: CG, s: [...solids], c: [...circ], h: [...HOUSES], l: [...LAD] };
		MAPK = previous.map;
		HW = previous.size;
		CG = previous.group;
		solids.length = circ.length = HOUSES.length = LAD.length = ROOMS.length = 0;
		solids.push(...previous.solids);
		circ.push(...previous.circ);
		HOUSES.push(...previous.houses);
		LAD.push(...previous.ladders);
		ROOMS.push(...previous.rooms);
	}

	function gridIndex(x, z) {
		const ix = Math.round((x - NAV_MIN) / NAV_STEP);
		const iz = Math.round((z - NAV_MIN) / NAV_STEP);
		if (ix < 0 || iz < 0 || ix >= NAV_SIZE || iz >= NAV_SIZE) return -1;
		return iz * NAV_SIZE + ix;
	}

	function isCityCellOpen(x, z) {
		const ground = hZombieCity(x, z);
		return MP[MAP].s.every(s => {
			if (x + 0.8 <= s[0] || x - 0.8 >= s[1] || z + 0.8 <= s[2] || z - 0.8 >= s[3]) return true;
			return s[4] <= ground + 0.35 || (s[5] !== undefined && s[5] > ground + 1.35);
		});
	}

	function buildNavigation() {
		const open = new Uint8Array(NAV_COUNT);
		for (let i = 0; i < NAV_COUNT; i++) {
			const x = NAV_MIN + (i % NAV_SIZE) * NAV_STEP;
			const z = NAV_MIN + Math.floor(i / NAV_SIZE) * NAV_STEP;
			open[i] = isCityCellOpen(x, z) ? 1 : 0;
		}
		navOpen = open;
	}

	function nearestOpenIndex(targetX, targetZ) {
		let start = gridIndex(targetX, targetZ);
		if (start < 0) start = gridIndex(Math.max(NAV_MIN, Math.min(-NAV_MIN, targetX)), Math.max(NAV_MIN, Math.min(-NAV_MIN, targetZ)));
		if (start < 0) return -1;
		if (navOpen[start]) return start;
		const cx = start % NAV_SIZE;
		const cz = Math.floor(start / NAV_SIZE);
		for (let r = 1; r < NAV_SIZE; r++) {
			for (let dz = -r; dz <= r; dz++) {
				for (let dx = -r; dx <= r; dx++) {
					if (Math.abs(dx) !== r && Math.abs(dz) !== r) continue;
					const x = cx + dx;
					const z = cz + dz;
					if (x < 0 || z < 0 || x >= NAV_SIZE || z >= NAV_SIZE) continue;
					const index = z * NAV_SIZE + x;
					if (navOpen[index]) return index;
				}
			}
		}
		return -1;
	}

	function fieldTo(targetX, targetZ) {
		const start = nearestOpenIndex(targetX, targetZ);
		const distance = new Int16Array(NAV_COUNT);
		distance.fill(-1);
		if (start < 0) return distance;
		const queue = new Int32Array(NAV_COUNT);
		let read = 0;
		let write = 0;
		queue[write++] = start;
		distance[start] = 0;
		while (read < write) {
			const current = queue[read++];
			const x = current % NAV_SIZE;
			const z = Math.floor(current / NAV_SIZE);
			for (const [dx, dz] of NAV_DIRS) {
				const nx = x + dx;
				const nz = z + dz;
				if (nx < 0 || nz < 0 || nx >= NAV_SIZE || nz >= NAV_SIZE) continue;
				const next = nz * NAV_SIZE + nx;
				if (!navOpen[next] || distance[next] >= 0) continue;
				distance[next] = distance[current] + 1;
				queue[write++] = next;
			}
		}
		return distance;
	}

	function livingPlayers() {
		const result = [];
		if (!P.dead && P.hp > 0) result.push({ id: myId, x: P.x, z: P.z, hp: P.hp, local: true });
		for (const id in peers) {
			const player = peers[id];
			if (player.h > 0 && player.zSeen && Number.isFinite(player.x) && Number.isFinite(player.z)) {
				result.push({ id: +id, x: player.x, z: player.z, hp: player.h, local: false, player });
			}
		}
		return result;
	}

	function refreshNavigation(players) {
		const fields = new Map();
		for (const player of players) fields.set(player.id, fieldTo(player.x, player.z));
		return fields;
	}

	function spawnPoint(players) {
		let best = ZOMBIE_SPAWNS[0];
		let bestScore = -Infinity;
		for (const point of ZOMBIE_SPAWNS) {
			if (!isCityCellOpen(point[0], point[1])) continue;
			let nearest = Infinity;
			for (const player of players) nearest = Math.min(nearest, Math.hypot(point[0] - player.x, point[1] - player.z));
			if (nearest < 34) continue;
			const score = -Math.abs(nearest - 58);
			if (score > bestScore) {
				bestScore = score;
				best = point;
			}
		}
		return best;
	}

	function addZombie(players) {
		const point = spawnPoint(players);
		const health = 90 + state.wave * 24;
		const zombie = makeZombie(state.nextId++, point[0], point[1], health);
		zombie.speed = Math.min(3.2, 1.75 + state.wave * 0.07);
		zombies.push(zombie);
		actors.set(zombie.id, zombie);
	}

	function removeKilledZombie(zombie, playerId) {
		state.kills[playerId] = (state.kills[playerId] || 0) + 1;
		if (playerId === myId) me.k = state.kills[playerId];
		else if (peers[playerId]) peers[playerId].k = state.kills[playerId];
		removeZombie(zombie);
		zombies = zombies.filter(item => item !== zombie);
	}

	function serverShot(message) {
		const id = Number.isInteger(message.id) ? message.id : myId;
		if (id < 0 || id > 7 || !Number.isInteger(message.w) || message.w < 0 || message.w >= W.length || !Array.isArray(message.a) || message.a.length > 12) return;
		const weapon = W[message.w];
		const shooter = id === myId ? P : peers[id];
		if (!shooter || shooter.dead || shooter.h <= 0 && id !== myId) return;
		if (!Number.isFinite(message.x) || !Number.isFinite(message.z) || !message.a.every(Number.isFinite)) return;
		if (Math.hypot(message.x - shooter.x, message.z - shooter.z) > 3) return;
		const now = performance.now();
		const last = state.shots[id] || 0;
		if (now - last < Math.max(35, weapon.r * 500)) return;
		state.shots[id] = now;
		const oldRY0 = RY0;
		const oldRY1 = RY1;
		const originX = id === myId ? P.x : shooter.x;
		const originZ = id === myId ? P.z : shooter.z;
		RY0 = id === myId ? PY() + 1.6 : (Number.isFinite(shooter.y) ? shooter.y : hAt(originX, originZ)) + 1.6;
		for (const angle of message.a) {
			const dx = Math.sin(angle);
			const dz = Math.cos(angle);
			let closest = null;
			let closestDistance = weapon.rg;
			for (const zombie of zombies) {
				const rx = zombie.x - originX;
				const rz = zombie.z - originZ;
				const distance = rx * dx + rz * dz;
				if (distance < 0 || distance > closestDistance || Math.abs(rx * dz - rz * dx) > 0.72) continue;
				RY1 = hAt(zombie.x, zombie.z) + 1.4;
				if (rayBlock(originX, originZ, dx, dz, distance, zombie.x, zombie.z) < distance - 0.45) continue;
				closest = zombie;
				closestDistance = distance;
			}
			if (!closest) continue;
			closest.hp -= weapon.d;
			if (closest.hp <= 0) removeKilledZombie(closest, id);
		}
		RY0 = oldRY0;
		RY1 = oldRY1;
	}

	function localZombieDamage(damage) {
		if (P.dead || P.inv > 0) return;
		P.hp -= damage;
		P.hurt = 0.35;
		P.inv = Math.max(P.inv, 0.35);
		snd(120, 0.12, 0.18, 'sawtooth');
		if (P.hp <= 0) {
			P.dead = 1;
			P.dt = 3;
			P.hp = 0;
			me.d++;
			feed('ZOMBIES ▸ ' + S.name);
			snd(90, 0.5, 0.2, 'sawtooth');
		}
	}

	function remoteZombieDamage(target, zombie) {
		const player = target.player;
		if (player.zHitCooldown > 0 || player.h <= 0) return;
		const damage = 12 + Math.min(12, state.wave * 1.5);
		player.h = Math.max(0, player.h - damage);
		player.zHitCooldown = 0.75;
		send({ t: 'za', to: target.id, d: damage, by: zombie.id });
	}

	function moveZombie(zombie, player, field, dt) {
		const current = gridIndex(zombie.x, zombie.z);
		let best = current;
		let bestDistance = current >= 0 ? field[current] : -1;
		if (current >= 0 && bestDistance >= 0) {
			const cx = current % NAV_SIZE;
			const cz = Math.floor(current / NAV_SIZE);
			for (const [dx, dz] of NAV_DIRS) {
				const nx = cx + dx;
				const nz = cz + dz;
				if (nx < 0 || nz < 0 || nx >= NAV_SIZE || nz >= NAV_SIZE) continue;
				const next = nz * NAV_SIZE + nx;
				if (navOpen[next] && field[next] >= 0 && field[next] < bestDistance) {
					best = next;
					bestDistance = field[next];
				}
			}
		}
		let tx = player.x;
		let tz = player.z;
		if (best >= 0 && best !== current && bestDistance >= 0) {
			tx = NAV_MIN + (best % NAV_SIZE) * NAV_STEP;
			tz = NAV_MIN + Math.floor(best / NAV_SIZE) * NAV_STEP;
		}
		const dx = tx - zombie.x;
		const dz = tz - zombie.z;
		const length = Math.hypot(dx, dz) || 1;
		const step = Math.min(zombie.speed * dt, length);
		const nx = zombie.x + dx / length * step;
		const nz = zombie.z + dz / length * step;
		if (isCityCellOpen(nx, zombie.z)) zombie.x = nx;
		if (isCityCellOpen(zombie.x, nz)) zombie.z = nz;
		zombie.target = player.id;
		zombie.mesh.rotation.y = Math.atan2(player.x - zombie.x, player.z - zombie.z);
	}

	function nextWave() {
		state.wave++;
		state.queue = Math.min(26, 4 + state.wave * 2 + Math.floor(Object.keys(peers).length / 2));
		state.spawnTimer = 0.2;
		state.intermission = 0;
	}

	function sendZombieState(dt) {
		state.syncTimer -= dt;
		if (state.syncTimer > 0) return;
		state.syncTimer = 0.12;
		send({
			t: 'zw',
			w: state.wave,
			q: state.queue,
			i: Math.ceil(state.intermission),
			z: zombies.map(z => [z.id, +z.x.toFixed(2), +z.z.toFixed(2), +z.mesh.rotation.y.toFixed(2), z.hp]),
			k: Object.entries(state.kills).map(([id, kills]) => [+id, kills])
		});
	}

	function hostUpdate(dt) {
		const players = livingPlayers();
		navTimer -= dt;
		if (navTimer <= 0) {
			state.fields = refreshNavigation(players);
			navTimer = 0.55;
		}
		for (const id in peers) {
			if (peers[id].zHitCooldown > 0) peers[id].zHitCooldown = Math.max(0, peers[id].zHitCooldown - dt);
		}

		if (state.intermission > 0) {
			state.intermission -= dt;
			if (state.intermission <= 0) nextWave();
		} else if (state.queue > 0) {
			state.spawnTimer -= dt;
			if (state.spawnTimer <= 0 && players.length) {
				addZombie(players);
				state.queue--;
				state.spawnTimer = 1.05;
			}
		} else if (!zombies.length) {
			state.intermission = 7;
		}

		for (const zombie of [...zombies]) {
			zombie.cooldown = Math.max(0, zombie.cooldown - dt);
			if (!players.length) continue;
			let target = players[0];
			for (const candidate of players) {
				if (Math.hypot(candidate.x - zombie.x, candidate.z - zombie.z) < Math.hypot(target.x - zombie.x, target.z - zombie.z)) target = candidate;
			}
			const field = state.fields && state.fields.get(target.id);
			moveZombie(zombie, target, field || new Int16Array(NAV_COUNT).fill(-1), dt);
			if (Math.hypot(target.x - zombie.x, target.z - zombie.z) < 1.55 && zombie.cooldown <= 0) {
				zombie.cooldown = 1.15;
				if (target.local) localZombieDamage(12 + Math.min(12, state.wave * 1.5));
				else remoteZombieDamage(target, zombie);
			}
		}
		sendZombieState(dt);
	}

	function applySnapshot(message) {
		if (!Number.isInteger(message.w) || message.w < 0 || !Array.isArray(message.z) || message.z.length > 32 || !Array.isArray(message.k)) return;
		state.wave = message.w;
		state.queue = Number.isInteger(message.q) && message.q >= 0 ? message.q : 0;
		state.intermission = Number.isFinite(message.i) ? Math.max(0, message.i) : 0;
		state.kills = {};
		for (const entry of message.k) {
			if (Array.isArray(entry) && Number.isInteger(entry[0]) && entry[0] >= 0 && entry[0] <= 7 && Number.isInteger(entry[1]) && entry[1] >= 0) {
				state.kills[entry[0]] = entry[1];
			}
		}
		const active = new Set();
		for (const entry of message.z) {
			if (!Array.isArray(entry) || entry.length < 5 || !Number.isInteger(entry[0]) || !entry.slice(1, 5).every(Number.isFinite)) continue;
			const [id, x, z, angle, health] = entry;
			if (id < 1 || Math.abs(x) > 150 || Math.abs(z) > 150 || health <= 0) continue;
			active.add(id);
			let zombie = actors.get(id);
			if (!zombie) {
				zombie = makeZombie(id, x, z, health);
				actors.set(id, zombie);
				zombies.push(zombie);
			}
			zombie.destX = x;
			zombie.destZ = z;
			zombie.hp = health;
			zombie.mesh.rotation.y = angle;
		}
		for (const zombie of [...zombies]) {
			if (!active.has(zombie.id)) {
				removeZombie(zombie);
				zombies = zombies.filter(item => item !== zombie);
			}
		}
	}

	function animateZombies(dt) {
		const now = performance.now() * 0.006;
		for (const zombie of zombies) {
			if (!isHost) {
				zombie.x += (zombie.destX - zombie.x) * Math.min(1, dt * 12);
				zombie.z += (zombie.destZ - zombie.z) * Math.min(1, dt * 12);
			}
			const mesh = zombie.mesh;
			const walk = now + zombie.phase;
			mesh.position.set(zombie.x, hAt(zombie.x, zombie.z) + Math.abs(Math.sin(walk)) * 0.045, zombie.z);
			mesh.userData.arms[0].rotation.x = 0.65 + Math.sin(walk) * 0.18;
			mesh.userData.arms[1].rotation.x = 0.65 - Math.sin(walk) * 0.18;
			mesh.userData.legs[0].rotation.x = Math.sin(walk) * 0.28;
			mesh.userData.legs[1].rotation.x = -Math.sin(walk) * 0.28;
		}
	}

	function updateHud(dt) {
		hudTimer -= dt;
		if (hudTimer > 0) return;
		hudTimer = 0.15;
		if (!hud) return;
		const kills = state.kills[myId] || 0;
		const remaining = zombies.length + state.queue;
		const breakText = state.intermission > 0 ? ` · nächste Welle in ${Math.ceil(state.intermission)} s` : '';
		hud.textContent = `FROSTFALL · WELLE ${Math.max(1, state.wave)} · ${remaining} FEINDE · ABSCHÜSSE ${kills}${breakText}`;
		hud.style.display = netGame && NMODE === MODE && (mode === 'play' || mode === 'pause') ? 'block' : 'none';
	}

	function initZombieSession() {
		clearZombies();
		state = createState();
		navTimer = 0;
		if (isHost) buildNavigation();
	}

	function zombieMessageDamage(message) {
		if (!netGame || NMODE !== MODE || message.to !== myId || P.dead || !Number.isFinite(message.d) || message.d <= 0) return;
		P.hp -= Math.min(30, message.d);
		P.hurt = 0.35;
		snd(120, 0.12, 0.18, 'sawtooth');
		if (P.hp <= 0) {
			P.hp = 0;
			P.dead = 1;
			P.dt = 3;
			me.d++;
			feed('ZOMBIES ▸ ' + S.name);
			snd(90, 0.5, 0.2, 'sawtooth');
		}
	}

	WS[MAP] = 150;
	MAPS[MAP] = ['FROSTFALL: RUINENVIERTEL', 'Verschneite, verwüstete Stadt · 300×300 m'];
	SPM[MAP] = ZOMBIE_SPAWNS;
	if (!ONL.includes(MAP)) ONL.push(MAP);
	TX[MAP] = tex('#ffffff', '#b9c3c9', 90, 40);
	TC[MAP] = [[0.88, 0.92, 0.95], [0.35, 0.39, 0.42]];
	FC[MAP] = 0xaab5bf;
	BF[MAP] = cityBuilder;
	buildCity();
	buildNavigation();

	hud = document.createElement('div');
	hud.setAttribute('role', 'status');
	hud.setAttribute('aria-live', 'polite');
	hud.style.cssText = 'position:fixed;top:max(8px,env(safe-area-inset-top));left:50%;transform:translateX(-50%);z-index:5;display:none;padding:7px 12px;border:1px solid #7cfc9a;background:rgba(5,12,16,.82);color:#e7f2eb;font:700 12px/1.35 "Courier New",monospace;text-align:center;max-width:96vw;pointer-events:none;text-shadow:0 1px 3px #000';
	document.body.appendChild(hud);

	const baseActMap = actMap;
	actMap = function (map) {
		if (NMODE === MODE) map = MAP;
		else if (map === MAP) map = 'inf';
		baseActMap(map);
		if (MAPK === MAP) {
			CLM = 0.42;
			FP.visible = true;
			snow.visible = !!S.snow;
			storm = Math.max(storm, 0.28);
			stormTarget = 0.4;
			stormTimer = Math.min(stormTimer, 18);
		}
	};

	const baseSetMode = setMode;
	setMode = function (value) {
		if (value === MODE) {
			NMODE = MODE;
			NMAP = MAP;
		} else {
			NMODE = value === 't' ? 't' : 'd';
			if (NMAP === MAP) NMAP = 'inf';
			baseSetMode(NMODE);
			return;
		}
		send({ t: 'map', m: MAP, md: MODE });
		lobby();
	};

	const baseSetMap = setMap;
	setMap = function (map) {
		if (NMODE === MODE) map = MAP;
		if (map === MAP && NMODE !== MODE) return;
		baseSetMap(map);
	};

	const baseLobby = lobby;
	lobby = function () {
		baseLobby();
		const options = document.querySelectorAll('#lobbyOptions select');
		if (isHost && options.length >= 3) {
			options[1].innerHTML = `<option value="d"${NMODE === 'd' ? ' selected' : ''}>Deathmatch</option><option value="t"${NMODE === 't' ? ' selected' : ''}>Team Deathmatch</option><option value="z"${NMODE === MODE ? ' selected' : ''}>Zombie Survival</option>`;
			const maps = NMODE === MODE ? [MAP] : ONL.filter(key => key !== MAP);
			options[2].innerHTML = maps.map(key => `<option value="${key}"${key === NMAP ? ' selected' : ''}>${esc(MAPS[key][0])}</option>`).join('');
		}
		const labels = document.querySelectorAll('#lobbyRoom small');
		if (labels.length > 1) labels[1].textContent = NMODE === MODE ? 'ZOMBIE SURVIVAL · NAHKAMPF · WELLEN' : NMODE === 't' ? 'TEAM DEATHMATCH' : 'DEATHMATCH';
	};

	const baseSetMapModeSend = send;
	send = function (message) {
		if (message && message.t === 'h' && netGame && NMODE === MODE) return;
		if (message && message.t === 'map') {
			message.md = NMODE;
			message.m = NMODE === MODE ? MAP : message.m === MAP ? 'inf' : message.m;
		} else if (message && message.t === 'start') {
			message.md = NMODE;
			message.map = NMODE === MODE ? MAP : NMAP;
		} else if (message && message.t === 's' && netGame && NMODE === MODE && isHost) {
			serverShot({ ...message, id: myId });
		}
		baseSetMapModeSend(message);
	};

	const baseNet = net;
	net = function (message) {
		if (message && message.t === 'map') {
			if (message.md === MODE) {
				NMODE = MODE;
				NMAP = MAP;
			} else if (message.md === 'd' || message.md === 't') {
				NMODE = message.md;
				NMAP = ONL.includes(message.m) && message.m !== MAP ? message.m : 'inf';
			}
			baseNet({ ...message, m: NMAP });
			if (mode === 'lobby') lobby();
			return;
		}
		if (message && message.t === 'start') {
			if (message.md === MODE) {
				NMODE = MODE;
				NMAP = MAP;
			} else if (message.md === 'd' || message.md === 't') {
				NMODE = message.md;
				NMAP = ONL.includes(message.map) && message.map !== MAP ? message.map : 'inf';
			}
			baseNet({ ...message, map: NMAP });
			return;
		}
		if (message && message.t === 'zw') {
			if (!isHost && NMODE === MODE && netGame) applySnapshot(message);
			return;
		}
		if (message && message.t === 'za') {
			zombieMessageDamage(message);
			return;
		}
		if (message && message.t === 'p' && peers[message.id]) peers[message.id].zSeen = 1;
		baseNet(message);
	};

	const baseOnShot = onShot;
	onShot = function (message) {
		baseOnShot(message);
		if (netGame && NMODE === MODE && isHost) serverShot(message);
	};

	const baseReset = reset;
	reset = function () {
		baseReset();
		if (netGame && NMODE === MODE) {
			yaw = Math.atan2(-P.x, -P.z) - Math.PI;
			P.a = yaw + Math.PI;
			initZombieSession();
		}
		else clearZombies();
	};

	const baseRespawn = respawn;
	respawn = function () {
		baseRespawn();
		if (netGame && NMODE === MODE) {
			yaw = Math.atan2(-P.x, -P.z) - Math.PI;
			P.a = yaw + Math.PI;
		}
	};

	const baseUpdate = update;
	update = function (dt) {
		baseUpdate(dt);
		if (netGame && NMODE === MODE) {
			if (isHost) hostUpdate(dt);
			animateZombies(dt);
		}
		updateHud(dt);
	};

	const baseLeave = leave;
	leave = function () {
		clearZombies();
		state = createState();
		hud.style.display = 'none';
		baseLeave();
	};

	const baseShoot = shoot;
	shoot = function () {
		if (!netGame || NMODE !== MODE) return baseShoot();
		const previousPeers = peers;
		peers = {};
		try {
			baseShoot();
		} finally {
			peers = previousPeers;
		}
	};

	const baseGo = go;
	go = function () {
		baseGo();
		if (netGame && NMODE === MODE) say('ZOMBIE SURVIVAL · Überlebe jede Welle und sammle Abschüsse.', 6);
	};

	const baseMenu = menu;
	menu = function (first) {
		baseMenu(first);
		hud.style.display = 'none';
	};
})();
