--[[
    https://github.com/ddoma4/ox_lib

    This file is licensed under LGPL-3.0 or higher <https://www.gnu.org/licenses/lgpl-3.0.en.html>
]]

---@class RegisteredKeybind
---@field resource string
---@field name string
---@field description string
---@field category? string
---@field mapper string
---@field defaultKey string
---@field hash number

---@type table<string, RegisteredKeybind>
local keybinds = {}
---@type table<string, string> Keybind id to raw key name.
local overrides = {}
local polling = false

-- Windows virtual key codes, as used by IsRawKeyPressed.
local rawKeys = {
    BACK = 8, TAB = 9, RETURN = 13, SHIFT = 16, CONTROL = 17, MENU = 18, CAPITAL = 20, SPACE = 32,
    PAGEUP = 33, PAGEDOWN = 34, END = 35, HOME = 36, LEFT = 37, UP = 38, RIGHT = 39, DOWN = 40, INSERT = 45, DELETE = 46,
}

for i = 0, 9 do
    rawKeys[tostring(i)] = 48 + i
    rawKeys['NUMPAD' .. i] = 96 + i
end

for i = 0, 25 do rawKeys[string.char(65 + i)] = 65 + i end
for i = 1, 12 do rawKeys['F' .. i] = 111 + i end

local function getId(resource, name) return ('%s:%s'):format(resource, name) end

local function trigger(id, action, key)
    TriggerEvent(('ox_lib:keybind:%s'):format(id), action, key)
end

---Runs only while at least one key has been changed.
local function startPolling()
    if polling or not next(overrides) then return end

    polling = true

    CreateThread(function()
        while next(overrides) do
            for id, key in pairs(overrides) do
                local code = rawKeys[key]

                -- Keys typed into the UI must not trigger anything.
                if not IsNuiFocused() and IsRawKeyPressed(code) then
                    trigger(id, 'press')
                elseif IsRawKeyReleased(code) then
                    trigger(id, 'release')
                end
            end

            Wait(0)
        end

        polling = false
    end)
end

AddEventHandler('ox_lib:registerKeybind', function(data)
    local id = getId(data.resource, data.name)
    keybinds[id] = data

    local key = GetResourceKvpString('ox_keybind:' .. id)

    if not key or not rawKeys[key] then return end

    overrides[id] = key

    -- The keybind adds its listener before it reports itself.
    trigger(id, 'override', key)
    startPolling()
end)

AddEventHandler('onClientResourceStop', function(resource)
    for id, data in pairs(keybinds) do
        if data.resource == resource then
            keybinds[id] = nil
            overrides[id] = nil
        end
    end
end)

local function getCurrentKey(data)
    local label = GetControlInstructionalButton(0, data.hash, true)

    -- `t_` marks a named key. Anything else is an icon code for a mouse button or a special key.
    return label and label:sub(1, 2) == 't_' and label:sub(3) or data.defaultKey
end

local function getEntries()
    local entries = {}

    for id, data in pairs(keybinds) do
        entries[#entries + 1] = {
            id = id,
            name = data.name,
            resource = data.resource,
            category = data.category or data.resource,
            description = data.description or data.name,
            key = overrides[id] or getCurrentKey(data),
            defaultKey = data.defaultKey,
            overridden = overrides[id] ~= nil,
        }
    end

    table.sort(entries, function(a, b) return a.id < b.id end)

    return entries
end

---Opens the searchable list of every ox_lib keybind and command.
function lib.openKeybinds()
    local ok, commands = pcall(lib.callback.await, 'ox_lib:getCommands', false)

    lib.setNuiFocus(false)
    SendNUIMessage({
        action = 'openKeybinds',
        data = { keybinds = getEntries(), commands = ok and commands or {} }
    })
end

---@param id string
---@param key? string Leave out to restore the default.
---@return boolean
function lib.rebindKey(id, key)
    if not keybinds[id] then return false end

    if key then
        key = key:upper()
        if not rawKeys[key] then return false end
        SetResourceKvp('ox_keybind:' .. id, key)
    else
        DeleteResourceKvp('ox_keybind:' .. id)
    end

    overrides[id] = key
    trigger(id, 'override', key)
    startPolling()

    return true
end

RegisterNUICallback('rebindKey', function(data, cb)
    local ok = lib.rebindKey(data.id, data.key)
    cb({ ok = ok, keybinds = getEntries() })
end)

RegisterNUICallback('closeKeybinds', function(_, cb)
    cb(1)
    lib.resetNuiFocus()
end)

RegisterCommand('ox_keybinds', function() lib.openKeybinds() end)

if cache.game == 'fivem' then
    lib.addKeybind({
        name = 'ox_lib-keybinds',
        description = locale('open_keybinds'),
        category = 'ox_lib',
        defaultKey = 'F10',
        onPressed = function() lib.openKeybinds() end,
    })
end
