--[[
    https://github.com/overextended/ox_lib

    This file is licensed under LGPL-3.0 or higher <https://www.gnu.org/licenses/lgpl-3.0.en.html>

    Copyright © 2025 Linden <https://github.com/thelindat>
]]

lib.raycast = {}

local StartShapeTestLosProbe = StartShapeTestLosProbe
local GetShapeTestResultIncludingMaterial = GetShapeTestResultIncludingMaterial
local glm_sincos = require 'glm'.sincos
local glm_rad = require 'glm'.rad
local math_abs = math.abs
local GetFinalRenderedCamCoord = GetFinalRenderedCamCoord
local GetFinalRenderedCamRot = GetFinalRenderedCamRot

---@alias ShapetestIgnore
---| 1 GLASS
---| 2 SEE_THROUGH
---| 3 GLASS | SEE_THROUGH
---| 4 NO_COLLISION
---| 7 GLASS | SEE_THROUGH | NO_COLLISION

---@alias ShapetestFlags integer
---| 1 INCLUDE_MOVER
---| 2 INCLUDE_VEHICLE
---| 4 INCLUDE_PED
---| 8 INCLUDE_RAGDOLL
---| 16 INCLUDE_OBJECT
---| 32 INCLUDE_PICKUP
---| 64 INCLUDE_GLASS
---| 128 INCLUDE_RIVER
---| 256 INCLUDE_FOLIAGE
---| 511 INCLUDE_ALL

---@param coords vector3
---@param destination vector3
---@param flags ShapetestFlags? Defaults to 511.
---@param ignore ShapetestIgnore? Defaults to 4.
---@return boolean hit
---@return number entityHit
---@return vector3 endCoords
---@return vector3 surfaceNormal
---@return number materialHash
function lib.raycast.fromCoords(coords, destination, flags, ignore)
    local handle = StartShapeTestLosProbe(coords.x, coords.y, coords.z, destination.x, destination.y,
        destination.z, flags or 511, cache.ped, ignore or 4)

    while true do
        Wait(0)
        local retval, hit, endCoords, surfaceNormal, material, entityHit = GetShapeTestResultIncludingMaterial(handle)

        if retval ~= 1 then
            return hit, entityHit, endCoords, surfaceNormal, material
        end
    end
end

local function getForwardVector()
    local sin, cos = glm_sincos(glm_rad(GetFinalRenderedCamRot(2)))
    return vec3(-sin.z * math_abs(cos.x), cos.z * math_abs(cos.x), sin.x)
end

---@param flags ShapetestFlags? Defaults to 511.
---@param ignore ShapetestIgnore? Defaults to 4.
---@param distance number? Defaults to 10.
function lib.raycast.fromCamera(flags, ignore, distance)
    local coords = GetFinalRenderedCamCoord()
    local destination = coords + getForwardVector() * (distance or 10)

    return lib.raycast.fromCoords(GetFinalRenderedCamCoord(), destination, flags, ignore)
end

---Vehicle bones that players interact with.
lib.raycast.vehicleBones = {
    'boot', 'bonnet',
    'door_dside_f', 'door_dside_r', 'door_pside_f', 'door_pside_r',
    'handle_dside_f', 'handle_dside_r', 'handle_pside_f', 'handle_pside_r',
    'window_lf', 'window_rf', 'window_lr', 'window_rr',
    'wheel_lf', 'wheel_rf', 'wheel_lr', 'wheel_rr',
    'petrolcap', 'petroltank', 'engine', 'seat_dside_f', 'seat_pside_f',
}

---Bone indexes never change for a model, so each model is only looked up once per bone list.
---@type table<table, table<number, { name: string, index: number }[]>>
local boneCache = setmetatable({}, { __mode = 'k' })

local function getBones(entity, names)
    local models = boneCache[names]

    if not models then
        models = {}
        boneCache[names] = models
    end

    local model = GetEntityModel(entity)
    local bones = models[model]

    if bones then return bones end

    bones = {}

    for i = 1, #names do
        local index = GetEntityBoneIndexByName(entity, names[i])
        if index ~= -1 then bones[#bones + 1] = { name = names[i], index = index } end
    end

    models[model] = bones

    return bones
end

---Finds the bone of an entity that is closest to a point.
---@param entity number
---@param coords vector3
---@param names? string[] Defaults to lib.raycast.vehicleBones. Reuse one table, since results are cached by it.
---@param maxDistance? number Defaults to 1.
---@return string? name
---@return number? index
---@return number? distance
function lib.raycast.getClosestBone(entity, coords, names, maxDistance)
    local bones = getBones(entity, names or lib.raycast.vehicleBones)
    local closest, closestDistance = nil, maxDistance or 1.0

    for i = 1, #bones do
        local bone = bones[i]
        local distance = #(GetWorldPositionOfEntityBone(entity, bone.index) - coords)

        if distance <= closestDistance then
            closest, closestDistance = bone, distance
        end
    end

    if closest then return closest.name, closest.index, closestDistance end
end

---Casts a ray from the camera and reports the bone that was hit. Does nothing between calls.
---@param options? { flags?: ShapetestFlags, ignore?: ShapetestIgnore, distance?: number, bones?: string[], boneDistance?: number }
---@return { entity: number, type: 'ped' | 'vehicle' | 'object', coords: vector3, normal: vector3, material: number, bone?: string, boneIndex?: number, boneDistance?: number }?
function lib.raycast.target(options)
    options = options or {}

    local hit, entity, coords, normal, material = lib.raycast.fromCamera(options.flags, options.ignore, options.distance)

    if not hit or hit == 0 or not entity or entity == 0 then return end

    -- A hit on the map reports a handle that is not a real entity.
    local entityType = GetEntityType(entity)

    if entityType == 0 then return end

    local bone, boneIndex, boneDistance

    if entityType == 2 or options.bones then
        bone, boneIndex, boneDistance = lib.raycast.getClosestBone(entity, coords, options.bones, options.boneDistance)
    end

    return {
        entity = entity,
        type = entityType == 1 and 'ped' or entityType == 2 and 'vehicle' or 'object',
        coords = coords,
        normal = normal,
        material = material,
        bone = bone,
        boneIndex = boneIndex,
        boneDistance = boneDistance,
    }
end

---@deprecated
lib.raycast.cam = lib.raycast.fromCamera

return lib.raycast
