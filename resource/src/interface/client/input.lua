--[[
    https://github.com/overextended/ox_lib

    This file is licensed under LGPL-3.0 or higher <https://www.gnu.org/licenses/lgpl-3.0.en.html>

    Copyright © 2025 Linden <https://github.com/thelindat>
]]

local input
local validators = {}

---@class InputDialogRowProps
---@field type 'input' | 'number' | 'checkbox' | 'select' | 'slider' | 'multi-select' | 'date' | 'date-range' | 'time' | 'textarea' | 'color'
---@field label string
---@field options? { value: string, label: string, default?: string }[]
---@field password? boolean
---@field icon? string | {[1]: IconProp, [2]: string};
---@field iconColor? string
---@field placeholder? string
---@field default? string | number
---@field disabled? boolean
---@field checked? boolean
---@field min? number
---@field max? number
---@field step? number
---@field autosize? boolean
---@field required? boolean
---@field format? string
---@field returnString? boolean
---@field clearable? boolean
---@field searchable? boolean
---@field description? string
---@field maxSelectedValues? number
---@field minLength? number
---@field maxLength? number
---@field name? string Lets other rows refer to this one.
---@field pattern? string JavaScript regular expression the text must match.
---@field patternMessage? string
---@field validate? string | fun(value: any, values: table<string | number, any>): boolean?, string? Name of a server callback, or a client function. Runs while typing.
---@field condition? InputCondition | InputCondition[] Shows the row only when every condition holds.

---@class InputCondition
---@field field string | number Row name or index.
---@field equals? any
---@field notEquals? any
---@field includes? any
---@field filled? boolean

---@class InputDialogOptionsProps
---@field allowCancel? boolean
---@field size? 'xs' | 'sm' | 'md' | 'lg' | 'xl'

---@param heading string
---@param rows string[] | InputDialogRowProps[]
---@param options InputDialogOptionsProps[]?
---@return string[] | number[] | boolean[] | nil
function lib.inputDialog(heading, rows, options)
    if input then return end
    input = promise.new()

    -- Backwards compat with string tables (build a normalized copy, don't mutate caller's rows)
    local normalized = table.create(#rows, 0)

    table.wipe(validators)

    for i = 1, #rows do
        local row = rows[i]

        if type(row) == 'string' then
            row = { type = 'input', label = row }
        elseif row.validate then
            validators[i] = row.validate
            row = table.clone(row)
            row.validate = true
        end

        normalized[i] = row
    end

    lib.setNuiFocus(false)
    SendNUIMessage({
        action = 'openDialog',
        data = {
            heading = heading,
            rows = normalized,
            options = options
        }
    })

    return Citizen.Await(input)
end

function lib.closeInputDialog()
    if not input then return end

    lib.resetNuiFocus()
    SendNUIMessage({
        action = 'closeInputDialog'
    })

    input:resolve(nil)
    input = nil
end

RegisterNUICallback('inputData', function(data, cb)
    cb(1)
    lib.resetNuiFocus()

    local promise = input
    input = nil

    promise:resolve(data)
end)

---Live validation of one row. Values are keyed by row index, and by name where given.
RegisterNUICallback('validateInput', function(data, cb)
    local validate = validators[data.index + 1]

    if not input or not validate then return cb({ valid = true }) end

    local ok, valid, message

    if type(validate) == 'string' then
        ok, valid, message = pcall(lib.callback.await, validate, false, data.value, data.values)
    else
        ok, valid, message = pcall(validate, data.value, data.values)
    end

    if not ok then
        lib.print.error(('input validation failed: %s'):format(valid))
        return cb({ valid = false })
    end

    cb({ valid = valid ~= false and valid ~= nil, message = message })
end)
