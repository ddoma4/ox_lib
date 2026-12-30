--[[
    https://github.com/ddoma4/ox_lib

    This file is licensed under LGPL-3.0 or higher <https://www.gnu.org/licenses/lgpl-3.0.en.html>
]]

---@class OxTheme
---@field mode 'dark' | 'light'
---@field accent? string Hex colour. Defaults to the ox:primaryColor convar.
---@field radius number Base radius in pixels, 0 to 16.
---@field blur number Backdrop blur in pixels, 0 to 24.
---@field speed number Animation speed, 0 (off) to 2.

local defaults = { mode = 'dark', radius = 8, blur = 0, speed = 1 }
local limits = { radius = { 0, 16 }, blur = { 0, 24 }, speed = { 0, 2 } }

local function load(key)
    local value = GetResourceKvpString(key)
    local ok, data = pcall(json.decode, value or '{}')

    return ok and type(data) == 'table' and data or {}
end

---Drops anything invalid, so that bad saved data cannot break the UI.
local function sanitize(data)
    local theme = table.clone(defaults)

    if data.mode == 'light' or data.mode == 'dark' then theme.mode = data.mode end
    if type(data.accent) == 'string' and data.accent:match('^#%x%x%x%x%x%x$') then theme.accent = data.accent end

    for key, range in pairs(limits) do
        local value = tonumber(data[key])
        if value then theme[key] = math.min(math.max(value, range[1]), range[2]) end
    end

    return theme
end

local theme = sanitize(load('ox_theme'))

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

function lib.openThemeSettings()
    lib.setNuiFocus(false)
    SendNUIMessage({ action = 'openTheme', data = theme })
end

RegisterNUICallback('saveTheme', function(data, cb)
    cb(1)
    if data then lib.setTheme(data) else lib.resetTheme() end
end)

RegisterNUICallback('previewTheme', function(data, cb)
    cb(1)
    announce(sanitize(data))
end)

RegisterNUICallback('closeTheme', function(_, cb)
    cb(1)
    -- Ends the preview when the player cancels.
    announce(theme)
    lib.resetNuiFocus()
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

---Lets the player drag notifications, progress and text UI to a new place.
function lib.editLayout()
    lib.setNuiFocus(false)
    SendNUIMessage({ action = 'editLayout', data = layout })
end

RegisterNUICallback('saveLayout', function(data, cb)
    cb(1)
    lib.resetNuiFocus()

    if not data then return end

    layout = sanitizeLayout(data)
    SetResourceKvp('ox_layout', json.encode(layout))
end)

RegisterCommand('ox_theme', function() lib.openThemeSettings() end)
RegisterCommand('ox_layout', function() lib.editLayout() end)
