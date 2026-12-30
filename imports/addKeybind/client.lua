--[[
    https://github.com/overextended/ox_lib

    This file is licensed under LGPL-3.0 or higher <https://www.gnu.org/licenses/lgpl-3.0.en.html>

    Copyright © 2025 Linden <https://github.com/thelindat>
]]

if cache.game == 'redm' then return end

---@class KeybindProps
---@field name string
---@field description string
---@field defaultMapper? string (see: https://docs.fivem.net/docs/game-references/input-mapper-parameter-ids/)
---@field defaultKey? string
---@field disabled? boolean
---@field disable? fun(self: CKeybind, toggle: boolean)
---@field onPressed? fun(self: CKeybind)
---@field onReleased? fun(self: CKeybind)
---@field category? string Group shown in the ox_lib keybind menu. Defaults to the resource name.
---@field [string] any

---@class CKeybind : KeybindProps
---@field currentKey string
---@field disabled boolean
---@field isPressed boolean
---@field hash number
---@field getCurrentKey fun(): string
---@field isControlPressed fun(): boolean

local keybinds = {}

local IsPauseMenuActive = IsPauseMenuActive
local GetControlInstructionalButton = GetControlInstructionalButton

local keybind_mt = {
    disabled = false,
    isPressed = false,
    defaultKey = '',
    defaultMapper = 'keyboard',
}

function keybind_mt:__index(index)
    return index == 'currentKey' and self:getCurrentKey() or keybind_mt[index]
end

function keybind_mt:getCurrentKey()
    if self.override then return self.override end

    return GetControlInstructionalButton(0, self.hash, true):sub(3)
end

function keybind_mt:isControlPressed()
    return self.isPressed
end

function keybind_mt:disable(toggle)
    self.disabled = toggle
    self.isPressed = false
end

---@param data KeybindProps
---@return CKeybind
function lib.addKeybind(data)
    ---@cast data CKeybind
    data.defaultKey = data.defaultKey or ''
    data.hash = joaat('+' .. data.name) | 0x80000000
    keybinds[data.name] = setmetatable(data, keybind_mt)

    local function press()
        if data.disabled or (IsPauseMenuActive() and not data.allowInPauseMenu) then return end
        data.isPressed = true
        if data.onPressed then data:onPressed() end
    end

    local function release()
        if data.disabled or (IsPauseMenuActive() and not data.allowInPauseMenu) then return end
        data.isPressed = false
        if data.onReleased then data:onReleased() end
    end

    -- A key chosen in the ox_lib keybind menu replaces the game's own mapping.
    RegisterCommand('+' .. data.name, function() if not data.override then press() end end)
    RegisterCommand('-' .. data.name, function() if not data.override then release() end end)

    AddEventHandler(('ox_lib:keybind:%s:%s'):format(cache.resource, data.name), function(action, key)
        if action == 'press' then return press() end
        if action == 'release' then return release() end

        data.override = key
        data.isPressed = false
    end)

    RegisterKeyMapping('+' .. data.name, data.description, data.defaultMapper, data.defaultKey)

    if data.secondaryKey then
        RegisterKeyMapping('~!+' .. data.name, data.description, data.secondaryMapper or data.defaultMapper, data.secondaryKey)
    end

    SetTimeout(500, function()
        TriggerEvent('chat:removeSuggestion', ('/+%s'):format(data.name))
        TriggerEvent('chat:removeSuggestion', ('/-%s'):format(data.name))
    end)

    TriggerEvent('ox_lib:registerKeybind', {
        resource = cache.resource,
        name = data.name,
        description = data.description,
        category = data.category,
        mapper = data.defaultMapper,
        defaultKey = data.defaultKey,
        hash = data.hash,
    })

    return data
end

return lib.addKeybind
