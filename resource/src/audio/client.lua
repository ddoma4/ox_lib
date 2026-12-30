--[[
    https://github.com/ddoma4/ox_lib

    This file is licensed under LGPL-3.0 or higher <https://www.gnu.org/licenses/lgpl-3.0.en.html>
]]

---@class SpatialSoundProps
---@field url? string Any URL the UI can load.
---@field file? string Path inside the calling resource. The file must be listed in its manifest.
---@field coords? vector3
---@field entity? number Follows this entity instead of using fixed coords.
---@field distance? number Beyond this distance the sound is silent. Defaults to 20.
---@field refDistance? number Full volume up to this distance. Defaults to 1.
---@field volume? number 0 to 1. Defaults to 0.5.
---@field loop? boolean
---@field occlusion? boolean Muffles the sound behind walls. Defaults to true.

---@type table<string, SpatialSoundProps>
local sounds = {}
local nextId = 0
local running = false
local UPDATE_INTERVAL = 100

local function getPosition(sound)
    if sound.entity then
        if not DoesEntityExist(sound.entity) then return end
        return GetEntityCoords(sound.entity)
    end

    return sound.coords
end

---World geometry only. A sound's own entity must not block it.
local function isOccluded(from, to)
    local hit = lib.raycast.fromCoords(from, to, 1 | 16, 7)
    return hit == true or hit == 1
end

local function update()
    local camera = GetFinalRenderedCamCoord()
    local rotation = GetFinalRenderedCamRot(2)
    local pitch, yaw = math.rad(rotation.x), math.rad(rotation.z)
    local forward = vec3(-math.sin(yaw) * math.cos(pitch), math.cos(yaw) * math.cos(pitch), math.sin(pitch))
    local list = {}

    for id, sound in pairs(sounds) do
        local position = getPosition(sound)

        if position then
            local inRange = #(position - camera) <= sound.distance

            list[#list + 1] = {
                id = id,
                position = { position.x, position.y, position.z },
                occluded = inRange and sound.occlusion ~= false and isOccluded(camera, position) or false,
            }
        else
            lib.stopSpatialSound(id)
        end
    end

    SendNUIMessage({
        action = 'updateSounds',
        data = {
            position = { camera.x, camera.y, camera.z },
            forward = { forward.x, forward.y, forward.z },
            sounds = list,
        }
    })
end

local function start()
    if running then return end

    running = true

    CreateThread(function()
        while next(sounds) do
            update()
            Wait(UPDATE_INTERVAL)
        end

        running = false
    end)
end

---Plays a sound at a place in the world.
---@param data SpatialSoundProps
---@return string id
function lib.playSpatialSound(data)
    local resource = GetInvokingResource() or cache.resource
    local url = data.url or data.file and ('https://cfx-nui-%s/%s'):format(resource, data.file)

    if not url then error('playSpatialSound needs a url or a file') end
    if not data.coords and not data.entity then error('playSpatialSound needs coords or an entity') end

    local coords = data.coords

    nextId += 1
    local id = ('%s:%d'):format(resource, nextId)

    local sound = {
        resource = resource,
        coords = coords and vec3(coords.x, coords.y, coords.z),
        entity = data.entity,
        distance = data.distance or 20.0,
        occlusion = data.occlusion,
    }

    sounds[id] = sound
    local position = getPosition(sound)

    if not position then
        sounds[id] = nil
        error('playSpatialSound was given an entity that does not exist')
    end

    SendNUIMessage({
        action = 'playSound',
        data = {
            id = id,
            url = url,
            position = { position.x, position.y, position.z },
            distance = sound.distance,
            refDistance = data.refDistance or 1.0,
            volume = data.volume or 0.5,
            loop = data.loop or false,
        }
    })

    start()

    return id
end

---@param id string
function lib.stopSpatialSound(id)
    if not sounds[id] then return end

    sounds[id] = nil
    SendNUIMessage({ action = 'stopSound', data = id })
end

---@param id string
---@param volume number
function lib.setSpatialSoundVolume(id, volume)
    if sounds[id] then SendNUIMessage({ action = 'soundVolume', data = { id = id, volume = volume } }) end
end

RegisterNUICallback('soundEnded', function(id, cb)
    cb(1)
    sounds[id] = nil
end)

AddEventHandler('onClientResourceStop', function(resource)
    for id, sound in pairs(sounds) do
        if sound.resource == resource then lib.stopSpatialSound(id) end
    end
end)
