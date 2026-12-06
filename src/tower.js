import { ArcRotateCamera } from '@babylonjs/core/Cameras/arcRotateCamera.js'
import '@babylonjs/core/Culling/ray.js'
import { Engine } from '@babylonjs/core/Engines/engine.js'
import { DirectionalLight } from '@babylonjs/core/Lights/directionalLight.js'
import { HemisphericLight } from '@babylonjs/core/Lights/hemisphericLight.js'
import '@babylonjs/core/Lights/Shadows/shadowGeneratorSceneComponent.js'
import { ShadowGenerator } from '@babylonjs/core/Lights/Shadows/shadowGenerator.js'
import { StandardMaterial } from '@babylonjs/core/Materials/standardMaterial.js'
import { Texture } from '@babylonjs/core/Materials/Textures/texture.js'
import { Color3, Color4 } from '@babylonjs/core/Maths/math.color.js'
import { Quaternion, Vector3, Vector4 } from '@babylonjs/core/Maths/math.vector.js'
import { CreateBox } from '@babylonjs/core/Meshes/Builders/boxBuilder.js'
import { CreateCylinder } from '@babylonjs/core/Meshes/Builders/cylinderBuilder.js'
import { CreateLineSystem } from '@babylonjs/core/Meshes/Builders/linesBuilder.js'
import { PhysicsActivationControl, PhysicsMotionType, PhysicsShapeType } from '@babylonjs/core/Physics/v2/IPhysicsEnginePlugin.js'
import { HavokPlugin } from '@babylonjs/core/Physics/v2/Plugins/havokPlugin.js'
import { PhysicsAggregate } from '@babylonjs/core/Physics/v2/physicsAggregate.js'
import '@babylonjs/core/Physics/joinedPhysicsEngineComponent.js'
import { Scene } from '@babylonjs/core/scene.js'
import HavokPhysics from '@babylonjs/havok'
import havokUrl from '@babylonjs/havok/lib/esm/HavokPhysics.wasm?url'
// The grain atlas uses two crops from the Unity project's Assets/FBX/t127889.jpg.
import woodUrl from './assets/wood.jpg'

const layers = 18
const blockHeight = 0.3
const slotWidth = 0.5
const blockLength = 1.5
const initialAngle = 45
const physicsStep = 1 / 120
const blocksPerLayer = 3
const pullDuration = 0.28
const layerOffset = 0.036
export const blockCount = layers * blocksPerLayer
export const removableCount = blockCount - blocksPerLayer

export async function createTower(canvas, onState) {
  const havok = await HavokPhysics({ locateFile: () => havokUrl })
  const engine = new Engine(canvas, true, { alpha: true, premultipliedAlpha: false })
  engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 1.5))
  const scene = new Scene(engine)
  scene.clearColor = new Color4(0, 0, 0, 0)
  const physics = new HavokPlugin(true, havok)
  scene.enablePhysics(new Vector3(0, -9.81, 0), physics)
  scene.getPhysicsEngine().setSubTimeStep(physicsStep * 1000)

  const camera = new ArcRotateCamera('orbit', Math.PI / 4, 1.36, 13.3, new Vector3(0, 2.66, 0), scene)
  camera.fov = 0.57
  camera.minZ = 0.1
  camera.maxZ = 65

  const fill = new HemisphericLight('fill', new Vector3(-0.35, 1, 0.55), scene)
  fill.intensity = 0.76
  fill.groundColor = new Color3(0.39, 0.43, 0.53)
  const sun = new DirectionalLight('sun', new Vector3(-0.54, -1, -0.45), scene)
  sun.position = new Vector3(3, 9, 4)
  sun.intensity = 1.45
  sun.diffuse = new Color3(1, 0.88, 0.74)
  sun.shadowMinZ = 1
  sun.shadowMaxZ = 19
  sun.shadowFrustumSize = 9

  const shadows = new ShadowGenerator(1024, sun)
  shadows.usePercentageCloserFiltering = true
  shadows.bias = 0.0009
  shadows.normalBias = 0.016
  shadows.setDarkness(0.33)

  const material = (id, hex) => {
    const surface = new StandardMaterial(id, scene)
    surface.diffuseColor = Color3.FromHexString(hex)
    surface.specularColor.set(0.06, 0.065, 0.075)
    return surface
  }
  const wood = new Texture(woodUrl, scene)
  wood.anisotropicFilteringLevel = 8
  const grain = ['#e5bd94', '#c7986e', '#f1cca5', '#d4a77e', '#e6b387'].map((hex, index) => {
    const surface = material(`wood-${index}`, hex)
    surface.diffuseTexture = wood
    return surface
  })
  const selectedGrain = material('selected wood', '#ffac60')
  selectedGrain.diffuseTexture = wood
  selectedGrain.emissiveColor = Color3.FromHexString('#593118')
  const longGrain = new Vector4(0.005, 0.515, 0.995, 0.985)
  const endGrain = new Vector4(0.005, 0.015, 0.995, 0.485)
  const blockUV = [longGrain, longGrain, endGrain, endGrain, longGrain, longGrain]
  const colliderSize = new Vector3(blockLength - 0.007, blockHeight, slotWidth - 0.01)

  const platform = CreateCylinder('platform', { diameter: 3.3, height: 0.18, tessellation: 64 }, scene)
  platform.position.y = -0.09
  platform.isPickable = false
  platform.material = material('platform', '#354d60')
  platform.receiveShadows = true
  new PhysicsAggregate(platform, PhysicsShapeType.CYLINDER, { mass: 0, friction: 0.9 }, scene)

  const floor = CreateBox('floor', { width: 15, height: 0.1, depth: 15 }, scene)
  floor.position.y = -0.255
  floor.isVisible = false
  floor.isPickable = false
  new PhysicsAggregate(floor, PhysicsShapeType.BOX, { mass: 0, friction: 0.9 }, scene)

  const rings = [1.57, 1.91, 2.23].map((radius, index) => {
    return Array.from({ length: 81 }, (_, step) => {
      const angle = step * Math.PI / 40
      return new Vector3(Math.cos(angle) * radius, index ? -0.193 : 0.006, Math.sin(angle) * radius)
    })
  })
  const markings = CreateLineSystem('platform markings', { lines: rings }, scene)
  markings.color = Color3.FromHexString('#87a9be')
  markings.alpha = 0.46
  markings.isPickable = false

  let blocks = new Map()
  let selection = null
  let angle = initialAngle
  let removed = 0
  let standingScore = 0
  let phase = 'ready'
  let pull = null
  let settleTime = 0
  let stillTime = 0
  let elapsedUnstable = 0
  const velocity = new Vector3()

  function publish() {
    onState({
      phase,
      removed,
      standingScore,
      remaining: blocks.size,
      angle: (Math.round(angle) % 360 + 360) % 360,
      selection,
    })
  }

  function select(id) {
    if (id === selection) return
    const previous = blocks.get(selection)
    if (previous) previous.mesh.material = previous.surface
    selection = id
    const current = blocks.get(selection)?.mesh
    if (current) current.material = selectedGrain
    publish()
  }

  function reset() {
    for (const { body, mesh } of blocks.values()) {
      shadows.removeShadowCaster(mesh)
      body.dispose()
      mesh.dispose()
    }
    blocks = new Map()
    selection = null
    removed = 0
    standingScore = 0
    phase = 'ready'
    pull = null
    settleTime = 0
    stillTime = 0
    elapsedUnstable = 0
    angle = initialAngle
    camera.alpha = Math.PI / 4
    camera.beta = 1.36

    for (let layer = 0; layer < layers; layer++) {
      for (let slot = 0; slot < blocksPerLayer; slot++) {
        const id = layer * blocksPerLayer + slot
        const mesh = CreateBox(`block-${id}`, {
          width: colliderSize.x,
          // Show a seam between layers while the colliders stay in contact.
          height: colliderSize.y - 0.008,
          depth: colliderSize.z,
          faceUV: blockUV,
        }, scene)
        const offset = (slot - 1) * slotWidth
        const turned = layer % 2 === 1
        const y = (layer + 0.5) * blockHeight + layer * 0.0002
        // A slight lean exposes how little support remains when only the center block is left.
        const lean = layer * layerOffset
        mesh.position.set(lean + (turned ? offset : 0), y, lean + (turned ? 0 : offset))
        mesh.rotationQuaternion = Quaternion.RotationAxis(Vector3.UpReadOnly, turned ? Math.PI / 2 : 0)
        const surface = grain[(layer * 7 + slot * 3) % grain.length]
        mesh.material = surface
        mesh.receiveShadows = true
        mesh.metadata = { id }
        shadows.addShadowCaster(mesh)

        const body = new PhysicsAggregate(mesh, PhysicsShapeType.BOX, {
          mass: 0.4,
          friction: 0.76,
          restitution: 0.01,
          startAsleep: true,
          extents: colliderSize,
        }, scene)
        body.body.setLinearDamping(0.35)
        body.body.setAngularDamping(0.45)
        blocks.set(id, { mesh, body, surface, y, layer, slot })
      }
    }
    publish()
  }

  function isRemovable(id) {
    return id !== null && id < removableCount && blocks.has(id)
  }

  function remove(id) {
    if (phase !== 'ready' || !isRemovable(id)) return
    const block = blocks.get(id)
    select(null)
    for (const { body } of blocks.values()) {
      physics.setActivationControl(body.body, PhysicsActivationControl.ALWAYS_ACTIVE)
    }
    const start = block.mesh.position.clone()
    const rotation = block.mesh.rotationQuaternion.clone()
    const direction = Vector3.Right().rotateByQuaternionToRef(rotation, new Vector3())
    if (Vector3.Dot(camera.position.subtract(start), direction) < 0) direction.negateInPlace()
    block.body.shape.material = { staticFriction: 0.36, dynamicFriction: 0.36, restitution: 0.01 }
    block.body.body.setMotionType(PhysicsMotionType.ANIMATED)
    pull = { id, block, start, rotation, direction, elapsed: 0 }
    phase = 'pulling'
    publish()
  }

  function finishPull() {
    const { block, id } = pull
    shadows.removeShadowCaster(block.mesh)
    block.body.dispose()
    block.mesh.dispose()
    blocks.delete(id)
    pull = null
    removed++
    phase = 'settling'
    settleTime = 0
    stillTime = 0
    elapsedUnstable = 0
    publish()
  }

  function blockAt(event) {
    const bounds = canvas.getBoundingClientRect()
    const hit = scene.pick(event.clientX - bounds.left, event.clientY - bounds.top,
      mesh => blocks.has(mesh.metadata?.id))
    const id = hit?.pickedMesh?.metadata.id ?? null
    return isRemovable(id) ? id : null
  }

  function selectNext(direction) {
    if (phase !== 'ready') return
    const candidates = Array.from(blocks.keys()).filter(isRemovable).reverse()
    if (!candidates.length) return
    const index = candidates.indexOf(selection)
    const next = index < 0 ? 0 : (index + direction + candidates.length) % candidates.length
    select(candidates[next])
    return blocks.get(selection)
  }

  function orbit(degrees, vertical = 0) {
    angle += degrees
    camera.beta = Math.max(0.83, Math.min(1.56, camera.beta + vertical))
    publish()
  }

  const pullTarget = new Vector3()
  scene.onBeforePhysicsObservable.add(() => {
    if (!pull) return
    pull.elapsed += physicsStep
    const progress = Math.min(pull.elapsed / pullDuration, 1)
    const travel = progress * progress * (3 - 2 * progress) * blockLength
    pull.direction.scaleToRef(travel, pullTarget)
    pullTarget.addInPlace(pull.start)
    pull.block.body.body.setTargetTransform(pullTarget, pull.rotation)
  })

  scene.onAfterPhysicsObservable.add(() => {
    if (pull) {
      if (pull.elapsed >= pullDuration) finishPull()
      return
    }
    if (phase !== 'settling' && (phase !== 'ready' || !removed)) return
    let fell = false
    let moving = false
    for (const { mesh, y, body } of blocks.values()) {
      if (y - mesh.position.y > 0.52 || mesh.position.y < -0.08) {
        fell = true
        break
      }
      if (phase !== 'settling' || moving) continue
      body.body.getLinearVelocityToRef(velocity)
      moving = velocity.lengthSquared() > 0.09 ** 2
      if (moving) continue
      body.body.getAngularVelocityToRef(velocity)
      moving = velocity.lengthSquared() > 0.18 ** 2
    }
    elapsedUnstable = fell ? elapsedUnstable + physicsStep : 0
    settleTime += physicsStep
    stillTime = moving || fell ? 0 : stillTime + physicsStep
    if (elapsedUnstable >= 0.13) {
      phase = 'collapsed'
      publish()
    } else if (phase === 'settling' && settleTime >= 0.7 && stillTime >= 0.32) {
      for (const { body } of blocks.values()) {
        physics.setActivationControl(body.body, PhysicsActivationControl.SIMULATION_CONTROLLED)
      }
      standingScore = removed
      phase = removed === removableCount ? 'cleared' : 'ready'
      publish()
    }
  })

  reset()
  new ResizeObserver(() => engine.resize()).observe(canvas)
  await scene.whenReadyAsync()
  engine.runRenderLoop(() => {
    const seconds = Math.min(engine.getDeltaTime() / 1000, 0.1)
    const target = angle * Math.PI / 180
    camera.alpha += (target - camera.alpha) * Math.min(1, 12 * seconds)
    scene.render()
  })

  return { blockAt, orbit, remove, reset, select, selectNext }
}
