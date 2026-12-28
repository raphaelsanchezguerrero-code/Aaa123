(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  if (!window.THREE) {
    $("dependency-error").classList.remove("hidden");
    return;
  }

  const weapons = [
    { name: "MK-18 RIFLE", damage: 34, rate: 105, magazine: 30, reload: 1300, spread: 0.008, color: 0x38bdf8 },
    { name: "VX-9 VECTOR", damage: 22, rate: 68, magazine: 45, reload: 1100, spread: 0.018, color: 0xf59e0b },
    { name: "M-82 RAILGUN", damage: 120, rate: 620, magazine: 8, reload: 1800, spread: 0.001, color: 0xf43f5e }
  ];
  const config = { env: "base", mode: "survival", weather: "clear", dayNight: true, weapon: 0, skin: 0x475569 };
  const state = {
    running: false, paused: false, hp: 100, score: 0, wave: 1, killed: 0,
    toSpawn: 6, ammo: 30, reloading: false, lastShot: 0, auto: true, focus: 100,
    focusActive: false, ads: false, dash: 0, dashCooldown: 0, combo: 1, comboTime: 0,
    yaw: 0, pitch: 0, joyX: 0, joyY: 0, mouseDown: false, keys: Object.create(null),
    lastSpawn: 0, time: 0, pointerLocked: false, selectedMode: "survival"
  };
  const canvas = $("game-canvas");
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1120);
  scene.fog = new THREE.FogExp2(0x0b1120, 0.012);
  const camera = new THREE.PerspectiveCamera(72, innerWidth / innerHeight, 0.1, 260);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  scene.add(camera);

  const ambient = new THREE.HemisphereLight(0xcbe8ff, 0x1e293b, 1);
  scene.add(ambient);
  const sun = new THREE.DirectionalLight(0xfff1cf, 1.5);
  sun.position.set(35, 55, 25);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  scene.add(sun);
  const environment = new THREE.Group();
  scene.add(environment);
  const player = new THREE.Vector3(0, 1.8, 12);
  const drones = [];
  const effects = [];
  const raycaster = new THREE.Raycaster();
  const clock = new THREE.Clock();
  let weaponGroup, muzzleFlash, rain, radarContext, lastRadar = 0;
  let audio;

  function sound(freq, duration = 0.12, type = "sawtooth") {
    try {
      audio ||= new (window.AudioContext || window.webkitAudioContext)();
      if (audio.state === "suspended") audio.resume();
      const osc = audio.createOscillator(), gain = audio.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, audio.currentTime);
      osc.frequency.exponentialRampToValueAtTime(Math.max(35, freq / 4), audio.currentTime + duration);
      gain.gain.setValueAtTime(0.13, audio.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + duration);
      osc.connect(gain); gain.connect(audio.destination);
      osc.start(); osc.stop(audio.currentTime + duration);
    } catch (error) {
      console.warn("Audio is unavailable in this browser.", error);
    }
  }

  function buildWeapon() {
    if (weaponGroup) camera.remove(weaponGroup);
    weaponGroup = new THREE.Group();
    const metal = new THREE.MeshStandardMaterial({ color: config.skin, metalness: 0.8, roughness: 0.25 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x111827, metalness: 0.55, roughness: 0.42 });
    const accent = new THREE.MeshBasicMaterial({ color: weapons[config.weapon].color });
    const body = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.15, 0.58), metal);
    body.position.set(0, 0, -0.12); weaponGroup.add(body);
    const barrelLength = config.weapon === 2 ? 0.82 : config.weapon === 1 ? 0.38 : 0.55;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, barrelLength, 10), dark);
    barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.03, -0.3 - barrelLength / 2); weaponGroup.add(barrel);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.18), dark);
    rail.position.set(0, 0.1, -0.04); weaponGroup.add(rail);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.124, 0.016, 0.38), accent);
    strip.position.set(0, 0.015, -0.14); weaponGroup.add(strip);
    muzzleFlash = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), new THREE.MeshBasicMaterial({ color: weapons[config.weapon].color, transparent: true, opacity: 0 }));
    muzzleFlash.position.set(0, 0.03, -0.34 - barrelLength); weaponGroup.add(muzzleFlash);
    weaponGroup.position.set(0.28, -0.26, -0.42);
    camera.add(weaponGroup);
  }

  function buildEnvironment() {
    while (environment.children.length) environment.remove(environment.children[0]);
    const palettes = {
      base: [0x27323a, 0x475569, 0x0ea5e9, 0x0c192c],
      city: [0x24272b, 0x41464c, 0xf59e0b, 0x1a1e24],
      desert: [0x8f6b43, 0xa67c52, 0xfb923c, 0x5c4328],
      industrial: [0x212724, 0x3a423d, 0x10b981, 0x141a16]
    };
    const [groundColor, structureColor, accentColor, fogColor] = palettes[config.env];
    scene.background.setHex(fogColor); scene.fog.color.setHex(fogColor);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(220, 220), new THREE.MeshStandardMaterial({ color: groundColor, roughness: 0.9 }));
    ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; environment.add(ground);
    const grid = new THREE.GridHelper(180, 36, accentColor, 0x475569);
    grid.position.y = 0.025; grid.material.transparent = true; grid.material.opacity = 0.17; environment.add(grid);
    const struct = new THREE.MeshStandardMaterial({ color: structureColor, roughness: 0.72, metalness: 0.25 });
    const glow = new THREE.MeshBasicMaterial({ color: accentColor });
    for (let i = 0; i < 28; i++) {
      const a = i / 28 * Math.PI * 2, dist = 24 + Math.random() * 48;
      const x = Math.cos(a) * dist, z = Math.sin(a) * dist;
      let mesh, h, radius;
      if (config.env === "city") {
        h = 12 + Math.random() * 22; const width = 6 + Math.random() * 7;
        mesh = new THREE.Mesh(new THREE.BoxGeometry(width, h, width), struct); radius = width * 0.7;
      } else if (config.env === "desert") {
        radius = 3 + Math.random() * 4; h = 5 + Math.random() * 9;
        mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(radius, 0), struct); mesh.scale.y = h / radius;
      } else if (config.env === "industrial" && i % 2 === 0) {
        h = 12; radius = 3.8; mesh = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, h, 14), struct);
      } else {
        h = i % 3 === 0 ? 9 : 4; const width = i % 3 === 0 ? 6 : 8;
        mesh = new THREE.Mesh(new THREE.BoxGeometry(width, h, 7), struct); radius = Math.max(width, 7) * 0.65;
      }
      mesh.position.set(x, h / 2, z); mesh.castShadow = true; mesh.receiveShadow = true; environment.add(mesh);
      if (config.env === "base" && i % 3 === 0) {
        const beacon = new THREE.Mesh(new THREE.BoxGeometry(2, 0.22, 0.22), glow);
        beacon.position.set(x, h + 0.2, z); environment.add(beacon);
      }
    }
    if (rain) scene.remove(rain);
    const count = 1400, positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) { positions[i * 3] = (Math.random() - .5) * 90; positions[i * 3 + 1] = Math.random() * 35; positions[i * 3 + 2] = (Math.random() - .5) * 90; }
    const geometry = new THREE.BufferGeometry(); geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    rain = new THREE.Points(geometry, new THREE.PointsMaterial({ color: 0x93c5fd, size: 0.12, transparent: true, opacity: .65 }));
    rain.visible = config.weather === "rain" || config.weather === "storm"; scene.add(rain);
  }

  function spawnDrone() {
    const angle = Math.random() * Math.PI * 2, distance = 34 + Math.random() * 20;
    const heavy = state.wave > 1 && Math.random() < 0.2;
    const scout = !heavy && Math.random() < 0.25;
    const group = new THREE.Group();
    const body = new THREE.Mesh(heavy ? new THREE.BoxGeometry(1.7, .7, 1.7) : new THREE.OctahedronGeometry(.72, 1),
      new THREE.MeshStandardMaterial({ color: heavy ? 0x451a1a : 0x1e293b, metalness: .8, roughness: .25 }));
    group.add(body);
    const eye = new THREE.Mesh(new THREE.SphereGeometry(heavy ? .35 : .23, 12, 12), new THREE.MeshBasicMaterial({ color: heavy ? 0xf59e0b : scout ? 0x38bdf8 : 0xf43f5e }));
    eye.position.z = .68; group.add(eye);
    const rotors = [];
    for (const [x, z] of [[-1,-1],[1,-1],[-1,1],[1,1]]) {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(.14,.1,.9), body.material);
      arm.position.set(x*.5,0,z*.5); group.add(arm);
      const rotor = new THREE.Mesh(new THREE.BoxGeometry(.8,.04,.12), new THREE.MeshBasicMaterial({color:0x38bdf8}));
      rotor.position.set(x*.9,.12,z*.9); group.add(rotor); rotors.push(rotor);
    }
    group.position.set(player.x + Math.cos(angle)*distance, 5 + Math.random()*7, player.z + Math.sin(angle)*distance);
    scene.add(group);
    const maxHp = heavy ? 135 + state.wave * 12 : scout ? 35 + state.wave * 3 : 55 + state.wave * 6;
    drones.push({ mesh: group, rotors, hp: maxHp, maxHp, heavy, scout, speed: heavy ? 3 : scout ? 8 : 5, fire: 2 + Math.random() * 2, phase: Math.random() * 6 });
  }

  function updateHud() {
    $("health-text").textContent = `${Math.ceil(state.hp)}%`; $("health-bar").style.width = `${state.hp}%`;
    $("focus-text").textContent = `${Math.floor(state.focus)}%`; $("focus-bar").style.width = `${state.focus}%`;
    $("score").textContent = String(state.score).padStart(5, "0"); $("wave").textContent = state.wave;
    $("targets").textContent = String(drones.length + state.toSpawn).padStart(2, "0");
    $("ammo").textContent = state.ammo; $("magazine").textContent = weapons[config.weapon].magazine;
    $("weapon-label").textContent = weapons[config.weapon].name;
    $("hud-mode").textContent = config.mode.toUpperCase(); $("hud-env").textContent = config.env.toUpperCase();
    $("hud-objective").textContent = config.mode === "training" ? "Entraînement libre" : `Détruire la vague (${state.killed})`;
    const objectiveSize = config.mode === "mission" ? 15 : state.toSpawn + state.killed + drones.length;
    $("objective-progress").style.width = config.mode === "training" ? "100%" : `${Math.min(100, state.killed / Math.max(1, objectiveSize) * 100)}%`;
  }

  function showTab(tab) {
    document.querySelectorAll(".tab").forEach(button => button.classList.toggle("active", button.dataset.tab === tab));
    document.querySelectorAll(".tab-content").forEach(section => section.classList.toggle("hidden", section.id !== `tab-${tab}`));
  }
  function renderWeapons() {
    $("weapon-list").innerHTML = weapons.map((weapon, i) => `<button class="weapon-card ${i === config.weapon ? "selected" : ""}" data-weapon="${i}"><b>${weapon.name}</b><small>Dégâts : ${weapon.damage}<br>Chargeur : ${weapon.magazine} balles<br>Cadence : ${Math.round(60000 / weapon.rate)} RPM</small></button>`).join("");
    $("weapon-list").querySelectorAll("[data-weapon]").forEach(button => button.addEventListener("click", () => {
      config.weapon = Number(button.dataset.weapon); state.ammo = weapons[config.weapon].magazine;
      renderWeapons(); buildWeapon(); updateHud();
    }));
  }
  function records() {
    const entries = JSON.parse(localStorage.getItem("aegis9.records") || "[]");
    $("records").innerHTML = entries.length ? entries.map((entry, i) => `<tr><td>${i+1}</td><td>${entry.score}</td><td>${entry.wave}</td><td>${entry.env}</td><td>${entry.mode}</td></tr>`).join("") : '<tr><td colspan="5">Aucun record enregistré</td></tr>';
  }
  function startGame() {
    state.running = true; state.paused = false; state.hp = 100; state.score = 0; state.wave = 1;
    state.killed = 0;
    const openingDrones = 2;
    state.toSpawn = config.mode === "training" ? 0 : (config.mode === "mission" ? 15 : 6) - openingDrones;
    state.ammo = weapons[config.weapon].magazine; state.focus = 100; state.combo = 1; state.reloading = false;
    state.time = 0; state.lastSpawn = 0; state.dashCooldown = 0; state.ads = false;
    drones.splice(0).forEach(drone => scene.remove(drone.mesh));
    buildEnvironment(); buildWeapon();
    $("menu").classList.add("hidden"); $("game-over").classList.add("hidden"); $("resume").classList.add("hidden");
    $("hud").classList.remove("hidden"); $("crosshair").classList.remove("hidden");
    $("mobile-controls").classList.remove("hidden");
    $("ads-scope").classList.add("hidden");
    for (let i = 0; i < openingDrones; i++) spawnDrone();
    canvas.requestPointerLock?.(); updateHud(); clock.start();
  }
  function endGame(victory = false) {
    state.running = false; document.exitPointerLock?.();
    $("hud").classList.add("hidden"); $("crosshair").classList.add("hidden"); $("mobile-controls").classList.add("hidden");
    $("result-label").textContent = victory ? "OBJECTIF ACCOMPLI" : "SYSTÈME COMPROMIS";
    $("result-title").textContent = victory ? "MISSION RÉUSSIE" : "MISSION TERMINÉE";
    $("final-score").textContent = `Score : ${state.score} · Vague : ${state.wave}`;
    $("game-over").classList.remove("hidden");
    const entries = JSON.parse(localStorage.getItem("aegis9.records") || "[]");
    entries.push({ score: state.score, wave: state.wave, env: config.env, mode: config.mode });
    entries.sort((a,b) => b.score - a.score);
    localStorage.setItem("aegis9.records", JSON.stringify(entries.slice(0,10))); records();
  }
  function reload() {
    if (state.reloading || state.ammo === weapons[config.weapon].magazine) return;
    state.reloading = true; $("reload-indicator").classList.remove("hidden"); sound(300,.24,"sine");
    setTimeout(() => { state.ammo = weapons[config.weapon].magazine; state.reloading = false; $("reload-indicator").classList.add("hidden"); updateHud(); }, weapons[config.weapon].reload);
  }
  function explode(position, color = 0xf97316) {
    for (let i = 0; i < 18; i++) {
      const material = new THREE.MeshBasicMaterial({ color: i % 2 ? color : 0xfef08a, transparent: true });
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(.12,.12,.12), material);
      mesh.position.copy(position); scene.add(mesh);
      effects.push({ mesh, velocity: new THREE.Vector3((Math.random()-.5)*12,Math.random()*9,(Math.random()-.5)*12), life:.6+Math.random()*.3 });
    }
  }
  function fire() {
    const weapon = weapons[config.weapon], now = performance.now();
    if (state.reloading || now - state.lastShot < weapon.rate) { if (!state.ammo && !state.reloading) reload(); return; }
    state.lastShot = now; if (state.ammo <= 0) { reload(); return; }
    state.ammo--; sound(config.weapon === 2 ? 520 : 170, config.weapon === 2 ? .3 : .1);
    muzzleFlash.material.opacity = 1; muzzleFlash.rotation.z = Math.random()*6;
    setTimeout(() => { if (muzzleFlash) muzzleFlash.material.opacity = 0; }, 55);
    const spread = state.ads ? .25 : state.focusActive ? .2 : 1;
    raycaster.setFromCamera(new THREE.Vector2((Math.random()-.5)*weapon.spread*spread,(Math.random()-.5)*weapon.spread*spread), camera);
    const hit = raycaster.intersectObjects(drones.map(drone => drone.mesh), true)[0];
    if (hit) {
      let target = hit.object; while (target.parent && !drones.some(drone => drone.mesh === target)) target = target.parent;
      const index = drones.findIndex(drone => drone.mesh === target);
      if (index >= 0) {
        const drone = drones[index]; drone.hp -= weapon.damage * (state.focusActive ? 1.3 : 1);
        explode(hit.point, drone.heavy ? 0xf59e0b : 0x38bdf8);
        if (drone.hp <= 0) destroyDrone(index);
      }
    }
    updateHud();
  }
  function destroyDrone(index) {
    const [drone] = drones.splice(index,1), position = drone.mesh.position.clone();
    scene.remove(drone.mesh); explode(position, drone.heavy ? 0xf59e0b : 0xf43f5e); sound(90,.32,"triangle");
    state.combo = Math.min(8,state.combo+1); state.score += (drone.heavy?250:100)*state.combo;
    state.focus = Math.min(100,state.focus+12); state.killed++;
    if (config.mode === "mission" && state.killed >= 15) { state.score += 500; endGame(true); return; }
    if (config.mode !== "training" && state.toSpawn === 0 && drones.length === 0) {
      state.wave++; state.killed=0; state.toSpawn=config.mode==="mission"?Math.max(0,15-(state.wave-1)*6):5+state.wave*2;
      state.hp=Math.min(100,state.hp+15);
    }
    updateHud();
  }
  function damage(amount) {
    if (config.mode === "training") return;
    state.hp = Math.max(0,state.hp-amount); $("damage-overlay").style.opacity = "1";
    setTimeout(() => $("damage-overlay").style.opacity = "0",160);
    if (!state.hp) endGame(); updateHud();
  }
  function triggerDash() {
    if (!state.running || state.dashCooldown > 0) return;
    state.dash = .18; state.dashCooldown = 1.1;
    sound(190,.18);
  }
  function drawRadar() {
    if (performance.now()-lastRadar < 90) return; lastRadar=performance.now();
    const c=$("radar"), ctx=radarContext || (radarContext=c.getContext("2d"));
    const w=c.width, center=w/2, radius=center-4;
    ctx.clearRect(0,0,w,w); ctx.fillStyle="#101611"; ctx.beginPath(); ctx.arc(center,center,radius,0,Math.PI*2); ctx.fill();
    ctx.strokeStyle="rgba(148,163,184,.25)";
    for (const scale of [.33,.66,1]) { ctx.beginPath();ctx.arc(center,center,radius*scale,0,Math.PI*2);ctx.stroke(); }
    ctx.beginPath();ctx.moveTo(center,4);ctx.lineTo(center,w-4);ctx.moveTo(4,center);ctx.lineTo(w-4,center);ctx.stroke();
    for (const drone of drones) {
      const dx=drone.mesh.position.x-player.x,dz=drone.mesh.position.z-player.z;
      const x=center+(dx*Math.cos(state.yaw)-dz*Math.sin(state.yaw))*0.7;
      const y=center+(dx*Math.sin(state.yaw)+dz*Math.cos(state.yaw))*0.7;
      ctx.fillStyle=drone.heavy?"#f59e0b":drone.scout?"#38bdf8":"#ef4444";
      ctx.beginPath();ctx.arc(Math.max(7,Math.min(w-7,x)),Math.max(7,Math.min(w-7,y)),drone.heavy?4:3,0,Math.PI*2);ctx.fill();
    }
    ctx.fillStyle="#fff";ctx.beginPath();ctx.arc(center,center,3,0,Math.PI*2);ctx.fill();
  }
  function update(dt) {
    if (!state.running || state.paused) return;
    state.time += dt;
    if (state.focusActive && state.focus > 0) state.focus=Math.max(0,state.focus-dt*28);
    else { state.focusActive=false; state.focus=Math.min(100,state.focus+dt*8); }
    const scale = state.focusActive ? 0.4 : 1;
    const step = dt * scale;
    const forward=new THREE.Vector3(-Math.sin(state.yaw),0,-Math.cos(state.yaw));
    const right=new THREE.Vector3(Math.cos(state.yaw),0,-Math.sin(state.yaw));
    let moving=false, speed=(state.keys.ShiftLeft?14:9)*dt;
    if(state.keys.KeyW||state.keys.ArrowUp){player.addScaledVector(forward,speed);moving=true;}
    if(state.keys.KeyS||state.keys.ArrowDown){player.addScaledVector(forward,-speed);moving=true;}
    if(state.keys.KeyA||state.keys.ArrowLeft){player.addScaledVector(right,-speed);moving=true;}
    if(state.keys.KeyD||state.keys.ArrowRight){player.addScaledVector(right,speed);moving=true;}
    player.addScaledVector(forward,-state.joyY*speed);player.addScaledVector(right,state.joyX*speed);
    if(Math.abs(state.joyX)+Math.abs(state.joyY)>.1)moving=true;
    if(state.dash>0){state.dash-=dt;player.addScaledVector(forward,dt*22);}
    state.dashCooldown=Math.max(0,state.dashCooldown-dt);
    player.x=THREE.MathUtils.clamp(player.x,-44,44);player.z=THREE.MathUtils.clamp(player.z,-44,44);
    camera.position.copy(player);camera.rotation.order="YXZ";camera.rotation.y=state.yaw;camera.rotation.x=state.pitch;
    const targetFov = state.ads ? (config.weapon === 2 ? 36 : 52) : state.focusActive ? 48 : state.keys.ShiftLeft&&moving ? 80 : 72;
    camera.fov=THREE.MathUtils.lerp(camera.fov,targetFov,dt*12);camera.updateProjectionMatrix();
    $("crosshair").classList.toggle("hidden",state.ads);$("ads-scope").classList.toggle("hidden",!state.ads);
    weaponGroup.position.lerp(new THREE.Vector3(state.ads?0:.28+(moving?Math.sin(state.time*7)*.012:0),state.ads?-.15:-.26,state.ads?-.34:-.42),dt*14);
    if(state.mouseDown||state.auto&&aimHasTarget())fire();
    if(config.mode!=="training"&&state.toSpawn>0&&state.time-state.lastSpawn>Math.max(1.6,3.8-state.wave*.12)&&drones.length<5){spawnDrone();state.toSpawn--;state.lastSpawn=state.time;}
    if(config.mode==="training"&&drones.length<3&&state.time-state.lastSpawn>2.5){spawnDrone();state.lastSpawn=state.time;}
    for(const drone of drones){
      drone.phase+=dt*3;drone.rotors.forEach(rotor=>rotor.rotation.y+=dt*24);
      const toward=new THREE.Vector3().subVectors(player,drone.mesh.position), distance=toward.length();
      if(distance>9){toward.normalize();drone.mesh.position.addScaledVector(toward,drone.speed*step);}
      drone.mesh.position.y=Math.max(2.5,drone.mesh.position.y+Math.sin(drone.phase)*dt*.6);
      drone.mesh.lookAt(player.x,drone.mesh.position.y,player.z);
      drone.fire-=dt;
      if(drone.fire<=0&&distance<38){drone.fire=2.4+Math.random()*2;damage(drone.heavy?12:6);}
    }
    for(let i=effects.length-1;i>=0;i--){
      const e=effects[i];e.life-=dt;e.mesh.position.addScaledVector(e.velocity,dt);e.velocity.y-=12*dt;e.mesh.material.opacity=Math.max(0,e.life);
      if(e.life<=0){scene.remove(e.mesh);e.mesh.geometry.dispose();e.mesh.material.dispose();effects.splice(i,1);}
    }
    if(rain.visible){const p=rain.geometry.attributes.position.array;for(let i=1;i<p.length;i+=3){p[i]-=dt*28;if(p[i]<0)p[i]=35;}rain.geometry.attributes.position.needsUpdate=true;}
    if(config.dayNight){const a=state.time*.035;sun.position.set(Math.cos(a)*55,Math.sin(a)*45+25,25);sun.intensity=Math.max(.2,Math.sin(a)*1.1+.5);}
    if(config.weather==="fog")scene.fog.density=.028;else scene.fog.density=.012;
    if(config.weather==="storm"&&Math.random()<.003){$("storm-flash").style.opacity=".7";setTimeout(()=>$("storm-flash").style.opacity="0",90);}
    drawRadar();updateHud();
  }
  function aimHasTarget(){
    raycaster.setFromCamera(new THREE.Vector2(0,0),camera);
    return raycaster.intersectObjects(drones.map(drone=>drone.mesh),true).length>0;
  }
  function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.05);update(dt);renderer.render(scene,camera);}

  document.querySelectorAll(".tab").forEach(button=>button.addEventListener("click",()=>showTab(button.dataset.tab)));
  for(const [selector,key] of [[".environments","env"],[".three","mode"],[".four","weather"]]){
    document.querySelectorAll(`${selector} [data-${key}]`).forEach(button=>button.addEventListener("click",()=>{
      document.querySelectorAll(`${selector} [data-${key}]`).forEach(item=>item.classList.remove("selected"));
      button.classList.add("selected");config[key]=button.dataset[key];
    }));
  }
  document.querySelectorAll("[data-skin]").forEach(button=>button.addEventListener("click",()=>{
    document.querySelectorAll("[data-skin]").forEach(item=>item.classList.remove("selected"));
    button.classList.add("selected");config.skin=Number(button.dataset.skin);buildWeapon();
  }));
  $("day-night").addEventListener("change",event=>config.dayNight=event.target.checked);
  $("deploy").addEventListener("click",startGame);$("retry").addEventListener("click",startGame);
  $("return-menu").addEventListener("click",()=>{$("game-over").classList.add("hidden");$("menu").classList.remove("hidden");});
  $("pause-button").addEventListener("click",()=>{state.paused=true;document.exitPointerLock?.();$("menu").classList.remove("hidden");$("resume").classList.remove("hidden");});
  $("resume").addEventListener("click",()=>{state.paused=false;$("menu").classList.add("hidden");canvas.requestPointerLock?.();});
  $("auto-button").addEventListener("click",()=>{state.auto=!state.auto;$("auto-status").textContent=state.auto?"ON":"OFF";$("auto-status").style.color=state.auto?"#34d399":"#fb7185";});
  $("touch-dash").addEventListener("click",triggerDash);
  $("touch-ads").addEventListener("click",()=>{state.ads=!state.ads;$("touch-ads").classList.toggle("selected",state.ads);});
  $("touch-weapon").addEventListener("click",()=>{config.weapon=(config.weapon+1)%weapons.length;state.ammo=weapons[config.weapon].magazine;buildWeapon();updateHud();});
  $("touch-focus").addEventListener("touchstart",e=>{e.preventDefault();state.focusActive=true;});
  $("touch-focus").addEventListener("touchend",()=>state.focusActive=false);
  $("touch-reload").addEventListener("click",reload);
  $("touch-fire").addEventListener("touchstart",e=>{e.preventDefault();state.mouseDown=true;});
  $("touch-fire").addEventListener("touchend",()=>state.mouseDown=false);
  $("touch-fire").addEventListener("touchcancel",()=>state.mouseDown=false);
  $("joystick").addEventListener("touchstart",e=>{e.preventDefault();moveJoystick(e);},{passive:false});
  $("joystick").addEventListener("touchmove",e=>{e.preventDefault();moveJoystick(e);},{passive:false});
  for(const event of ["touchend","touchcancel"])$("joystick").addEventListener(event,()=>{state.joyX=state.joyY=0;$("joystick-knob").style.transform="translate(0,0)";});
  function moveJoystick(event){
    const rect=$("joystick").getBoundingClientRect(),touch=event.touches[0];
    let dx=touch.clientX-(rect.left+rect.width/2),dy=touch.clientY-(rect.top+rect.height/2);
    const max=rect.width*.34,len=Math.hypot(dx,dy);if(len>max){dx=dx/len*max;dy=dy/len*max;}
    state.joyX=dx/max;state.joyY=dy/max;$("joystick-knob").style.transform=`translate(${dx}px,${dy}px)`;
  }
  addEventListener("keydown",event=>{
    state.keys[event.code]=true;
    if(event.code==="KeyR")reload();
    if(event.code==="KeyQ")state.focusActive=!state.focusActive;
    if(event.code==="KeyE"||event.code==="Space")triggerDash();
    if(event.code==="KeyT")$("auto-button").click();
    if(event.code==="Digit1"||event.code==="Digit2"||event.code==="Digit3"){
      config.weapon=Number(event.code.slice(-1))-1;state.ammo=weapons[config.weapon].magazine;buildWeapon();updateHud();
    }
    if((event.code==="Escape"||event.code==="KeyP")&&state.running){state.paused=true;document.exitPointerLock?.();$("menu").classList.remove("hidden");$("resume").classList.remove("hidden");}
  });
  addEventListener("keyup",event=>state.keys[event.code]=false);
  addEventListener("mousedown",event=>{if(event.button===0&&state.running&&!state.paused)state.mouseDown=true;if(event.button===2&&state.running)state.ads=true;});
  addEventListener("mouseup",event=>{if(event.button===0)state.mouseDown=false;if(event.button===2)state.ads=false;});
  addEventListener("contextmenu",event=>event.preventDefault());
  addEventListener("mousemove",event=>{
    if(!state.running||state.paused)return;
    if(document.pointerLockElement===canvas){state.yaw-=event.movementX*.0022;state.pitch=THREE.MathUtils.clamp(state.pitch-event.movementY*.0022,-1.15,1.15);}
  });
  canvas.addEventListener("touchstart",event=>{if(!state.running||state.paused)return;canvas._touch=event.touches[0];},{passive:true});
  canvas.addEventListener("touchmove",event=>{
    if(!canvas._touch||!state.running)return;const t=event.touches[0];
    state.yaw-=(t.clientX-canvas._touch.clientX)*.005;state.pitch=THREE.MathUtils.clamp(state.pitch-(t.clientY-canvas._touch.clientY)*.005,-1.15,1.15);canvas._touch=t;
  },{passive:true});
  document.addEventListener("pointerlockchange",()=>{
    state.pointerLocked=document.pointerLockElement===canvas;
    if(state.running&&!state.paused&&!state.pointerLocked&&!("ontouchstart" in window))$("resume-hint").classList.remove("hidden");
    else $("resume-hint").classList.add("hidden");
  });
  $("resume-hint").addEventListener("click",()=>canvas.requestPointerLock?.());
  addEventListener("resize",()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);});
  records();renderWeapons();buildEnvironment();buildWeapon();animate();
})();
