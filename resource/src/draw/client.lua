--[[
    https://github.com/ddoma4/ox_lib

    This file is licensed under LGPL-3.0 or higher <https://www.gnu.org/licenses/lgpl-3.0.en.html>
]]

---@class DrawPlace
---@field position? vector2 | { x: number, y: number } Screen position from 0 to 1. Defaults to the centre.
---@field coords? vector3 World position. Used instead of `position`.
---@field entity? number Follows this entity. Used instead of `position`.
---@field offset? vector3 Added to the world position.
---@field distance? number World drawings are hidden beyond this distance. Defaults to 10.
---@field scale? boolean World drawings get smaller with distance. Defaults to true.
---@field opacity? number 0 to 1.

---@class DrawTextProps : DrawPlace
---@field text string Markdown, and `{{key}}` for synced state.
---@field size? number Pixels. Defaults to 16.
---@field weight? 400 | 500 | 600 | 700
---@field color? string
---@field background? boolean | string `true` for a panel in the player's theme, or a colour.
---@field align? 'left' | 'center' | 'right'
---@field icon? string | { [1]: string, [2]: string }

---@class DrawImageProps : DrawPlace
---@field url? string Any PNG or SVG the UI can load.
---@field file? string PNG or SVG inside the calling resource. It must be listed in that resource's manifest.
---@field svg? string SVG markup.
---@field width? number Pixels. Defaults to 128.
---@field height? number Pixels. Follows from the width when left out.
---@field radius? number Corner radius in pixels.

---Fields the UI needs. Everything else stays here.
local uiFields = {
    text = { 'text', 'size', 'weight', 'color', 'background', 'align', 'icon', 'opacity' },
    image = { 'url', 'svg', 'width', 'height', 'radius', 'opacity' },
}

---Within this many metres a drawing has its full size.
local FULL_SIZE_DISTANCE = 3.0
local MIN_SCALE = 0.35
local IDLE_WAIT = 250

local draws = {}
local nextId = 0
local running = false

local function toVector(value)
    return value and vec3(value.x or value[1], value.y or value[2], value.z or value[3]) or nil
end

local function isWorld(draw) return draw.coords ~= nil or draw.entity ~= nil end

local function send(draw)
    local world = isWorld(draw)
    local position = draw.position
    local data = {
        id = draw.id,
        kind = draw.kind,
        world = world,
        x = not world and (position and (position.x or position[1]) or 0.5) or nil,
        y = not world and (position and (position.y or position[2]) or 0.5) or nil,
    }

    local fields = uiFields[draw.kind]

    for i = 1, #fields do data[fields[i]] = draw[fields[i]] end

    SendNUIMessage({ action = 'draw', data = data })
end

---Adds the change since the last frame, if there is one, to `moves`.
local function move(draw, camera, moves)
    local position = draw.coords

    if draw.entity then
        if not DoesEntityExist(draw.entity) then
            lib.removeDraw(draw.id)
            return false
        end

        position = GetEntityCoords(draw.entity)
    end

    if draw.offset then position = position + draw.offset end

    local distance = #(position - camera)
    local onScreen, x, y = false, nil, nil

    if distance <= draw.distance then
        onScreen, x, y = GetScreenCoordFromWorldCoord(position.x, position.y, position.z)
    end

    if not onScreen or onScreen == 0 then
        if draw.x then
            draw.x = nil
            moves[#moves + 1] = { id = draw.id }
        end

        -- In range but behind the camera still needs a check every frame.
        return distance <= draw.distance
    end

    local scale = draw.scale == false and 1 or math.max(MIN_SCALE, math.min(1, FULL_SIZE_DISTANCE / math.max(distance, 0.1)))

    if x ~= draw.x or y ~= draw.y or scale ~= draw.currentScale then
        draw.x, draw.y, draw.currentScale = x, y, scale
        moves[#moves + 1] = { id = draw.id, x = x, y = y, scale = scale }
    end

    return true
end

---Runs only while there is something to draw in the world.
local function start()
    if running then return end

    running = true

    CreateThread(function()
        while true do
            local camera = GetFinalRenderedCamCoord()
            local moves, count, near = {}, 0, false

            for _, draw in pairs(draws) do
                if isWorld(draw) then
                    count += 1
                    if move(draw, camera, moves) then near = true end
                end
            end

            if #moves > 0 then SendNUIMessage({ action = 'moveDraws', data = moves }) end
            if count == 0 then break end

            Wait(near and 0 or IDLE_WAIT)
        end

        running = false
    end)
end

local function prepare(draw, resource)
    draw.coords = toVector(draw.coords)
    draw.offset = toVector(draw.offset)
    draw.distance = draw.distance or 10.0

    if draw.kind == 'image' and draw.file then
        draw.url = ('https://cfx-nui-%s/%s'):format(resource, draw.file)
    end
end

local function create(kind, data)
    local draw = table.clone(data)
    nextId += 1

    draw.kind = kind
    draw.resource = GetInvokingResource() or cache.resource
    draw.id = ('%s:draw:%d'):format(draw.resource, nextId)
    -- Set by this file only.
    draw.x, draw.y, draw.currentScale = nil, nil, nil

    prepare(draw, draw.resource)
    draws[draw.id] = draw
    send(draw)

    if isWorld(draw) then start() end

    return draw.id
end

---Draws text in the UI font on the screen or in the world. It stays until lib.removeDraw is called.
---@param data DrawTextProps
---@return string id
function lib.drawText(data)
    if not data.text then error('drawText needs a text') end

    return create('text', data)
end

---Draws a PNG or SVG on the screen or in the world. It stays until lib.removeDraw is called.
---@param data DrawImageProps
---@return string id
function lib.drawImage(data)
    if not data.url and not data.file and not data.svg then error('drawImage needs a url, a file or svg markup') end

    return create('image', data)
end

---Changes a drawing. Fields that are left out keep their value.
---@param id string
---@param changes DrawTextProps | DrawImageProps
---@return boolean
function lib.updateDraw(id, changes)
    local draw = draws[id]

    if not draw then return false end

    local moved = changes.coords or changes.entity or changes.offset or changes.position

    if changes.position then draw.coords, draw.entity = nil, nil end
    if changes.coords then draw.entity = nil end
    if changes.url or changes.file or changes.svg then draw.url, draw.file, draw.svg = nil, nil, nil end

    for key, value in pairs(changes) do
        if key ~= 'id' and key ~= 'kind' and key ~= 'resource' then draw[key] = value end
    end

    prepare(draw, draw.resource)

    if moved then draw.x = nil end

    send(draw)
    if isWorld(draw) then start() end

    return true
end

---@param id string
---@return boolean
function lib.removeDraw(id)
    if not draws[id] then return false end

    draws[id] = nil
    SendNUIMessage({ action = 'removeDraw', data = id })

    return true
end

AddEventHandler('onClientResourceStop', function(resource)
    for id, draw in pairs(draws) do
        if draw.resource == resource then lib.removeDraw(id) end
    end
end)
