-- Some users have locale set from ox_lib v2
if GetResourceKvpInt('reset_locale') ~= 1 then
    DeleteResourceKvp('locale')
    SetResourceKvpInt('reset_locale', 1)
end

---@generic T
---@param fn fun(key): unknown
---@param key string
---@param default? T
---@return T
local function safeGetKvp(fn, key, default)
    local ok, result = pcall(fn, key)

    if not ok then
        DeleteResourceKvp(key)
        return default
    end

    return result or default
end

local settings = {
    default_locale = GetConvar('ox:locale', 'en'),
    notification_position = safeGetKvp(GetResourceKvpString, 'notification_position', 'top-right'),
    notification_audio = safeGetKvp(GetResourceKvpInt, 'notification_audio') == 1
}

local userLocales = GetConvarInt('ox:userLocales', 1) == 1

settings.locale = userLocales and safeGetKvp(GetResourceKvpString, 'locale') or settings.default_locale

local function set(key, value)
    if settings[key] == value then return false end

    settings[key] = value
    local valueType = type(value)

    if valueType == 'nil' then
        DeleteResourceKvp(key)
    elseif valueType == 'string' then
        SetResourceKvp(key, value)
    elseif valueType == 'table' then
        SetResourceKvp(key, json.encode(value))
    elseif valueType == 'number' then
        SetResourceKvpInt(key, value)
    elseif valueType == 'boolean' then
        SetResourceKvpInt(key, value and 1 or 0)
    else
        return false
    end

    return true
end

local positions = {
    ['top-left'] = true, top = true, ['top-right'] = true, ['center-left'] = true,
    ['center-right'] = true, ['bottom-left'] = true, bottom = true, ['bottom-right'] = true,
}

local function hasLocale(key)
    return type(key) == 'string' and key:match('^[%w-]+$') and LoadResourceFile(cache.resource, ('locales/%s.json'):format(key)) ~= nil
end

---Opens the menu with every setting of ox_lib.
---@param tab? 'appearance' | 'notifications' | 'layout' | 'keybinds' | 'commands' | 'language'
function lib.openSettings(tab)
    lib.setNuiFocus(false)
    SendNUIMessage({
        action = 'openSettings',
        data = {
            tab = tab,
            theme = lib.getTheme(),
            sound = settings.notification_audio,
            position = settings.notification_position,
            locale = settings.locale,
            locales = userLocales and GlobalState['ox_lib:locales'] or nil,
            keybinds = lib.getKeybinds(),
        }
    })

    -- Only the server knows the commands. The menu does not wait for them.
    CreateThread(function()
        local ok, commands = pcall(lib.callback.await, 'ox_lib:getCommands', false)
        if ok and commands then SendNUIMessage({ action = 'setCommands', data = commands }) end
    end)
end

RegisterNUICallback('saveSettings', function(data, cb)
    cb(1)

    if type(data.sound) == 'boolean' then set('notification_audio', data.sound) end

    if positions[data.position] then
        set('notification_position', data.position)
        lib.notify({ id = 'ox_lib:settings', title = locale('ui.settings.example'), type = 'success' })
    end

    if userLocales and hasLocale(data.locale) and set('locale', data.locale) then lib.setLocale(data.locale) end
end)

RegisterNUICallback('closeSettings', function(_, cb)
    cb(1)
    lib.resetNuiFocus()
end)

RegisterCommand('ox_lib', function() lib.openSettings() end)

return settings
