--[[
    https://github.com/ddoma4/ox_lib

    This file is licensed under LGPL-3.0 or higher <https://www.gnu.org/licenses/lgpl-3.0.en.html>
]]

---@class OxTheme
---@field mode 'dark' There is no light mode. Other resources still read this.
---@field accent? string Hex colour. Defaults to the ox:primaryColor convar.
---@field radius number Base radius in pixels, 0 to 16.
---@field speed number Animation speed, 0 (off) to 2.

local defaults = { mode = 'dark', radius = 8, speed = 1 }
local limits = { radius = { 0, 16 }, speed = { 0, 2 } }

local function load(key)
    local value = GetResourceKvpString(key)
    local ok, data = pcall(json.decode, value or '{}')

    return ok and type(data) == 'table' and data or {}
end

---Drops anything invalid, so that bad saved data cannot break the UI.
local function sanitize(data)
    local theme = table.clone(defaults)

    if type(data.accent) == 'string' and data.accent:match('^#%x%x%x%x%x%x$') then theme.accent = data.accent end

    for key, range in pairs(limits) do
        local value = tonumber(data[key])
        if value then theme[key] = math.min(math.max(value, range[1]), range[2]) end
    end

    return theme
end

local saved = load('ox_theme')
local theme = sanitize(saved)

-- Other resources read this too, and would stay light.
if saved.mode == 'light' then SetResourceKvp('ox_theme', json.encode(theme)) end

---@return OxTheme
function lib.getTheme() return theme end

---Tells other resources, so that their interfaces can follow. `ox_lib:themeChanged` also fires while the player tries out a theme.
local function announce(value) TriggerEvent('ox_lib:themeChanged', value) end

---Changes and saves the player's theme. Fields that are left out keep their value.
---@param changes table
function lib.setTheme(changes)
    local merged = table.clone(theme)

    for key, value in pairs(changes) do merged[key] = value end

    theme = sanitize(merged)
    SetResourceKvp('ox_theme', json.encode(theme))
    SendNUIMessage({ action = 'setTheme', data = theme })
    announce(theme)
end

function lib.resetTheme()
    theme = table.clone(defaults)
    DeleteResourceKvp('ox_theme')
    SendNUIMessage({ action = 'setTheme', data = theme })
    announce(theme)
end

function lib.openThemeSettings() lib.openSettings('appearance') end

RegisterNUICallback('saveTheme', function(data, cb)
    cb(1)
    if data then lib.setTheme(data) else lib.resetTheme() end
end)

RegisterNUICallback('previewTheme', function(data, cb)
    cb(1)
    announce(sanitize(data))
end)

-- Layout: positions are the element's centre, as a fraction of the screen.
local movable = { notify = true, progress = true, textUi = true }

local function sanitizeLayout(data)
    local layout = {}

    for key in pairs(movable) do
        local position = data[key]
        local x, y = type(position) == 'table' and tonumber(position.x), type(position) == 'table' and tonumber(position.y)

        if x and y then
            layout[key] = { x = math.min(math.max(x, 0), 1), y = math.min(math.max(y, 0), 1) }
        end
    end

    return layout
end

local layout = sanitizeLayout(load('ox_layout'))

---@return table<'notify' | 'progress' | 'textUi', { x: number, y: number }>
function lib.getLayout() return layout end

local function storeLayout(data)
    layout = sanitizeLayout(data)
    SetResourceKvp('ox_layout', json.encode(layout))
end

local isFromSettings = false

---Lets the player drag notifications, progress and text UI to a new place.
function lib.editLayout()
    lib.setNuiFocus(false)
    SendNUIMessage({ action = 'editLayout', data = layout })
end

RegisterNUICallback('saveLayout', function(data, cb)
    cb(1)
    lib.resetNuiFocus()

    if data then storeLayout(data) end

    if isFromSettings then
        isFromSettings = false
        lib.openSettings('layout')
    end
end)

RegisterNUICallback('openLayout', function(_, cb)
    cb(1)
    isFromSettings = true
    lib.editLayout()
end)

---Puts one element back in its usual place, or all of them.
RegisterNUICallback('resetLayout', function(id, cb)
    cb(1)

    local kept = {}

    if id then
        for key, position in pairs(layout) do
            if key ~= id then kept[key] = position end
        end
    end

    storeLayout(kept)
end)
