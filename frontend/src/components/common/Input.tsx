import React from 'react'

interface InputProps {
    type?: 'text' | 'password' | 'email' | 'number'
    placeholder?: string
    value: string | number
    onChange:(e:React.ChangeEvent<HTMLInputElement>) => void
    label?: string
    error?: string
    className?: string
    inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode']
    onFocus?: React.FocusEventHandler<HTMLInputElement>
    onBlur?: React.FocusEventHandler<HTMLInputElement>
}

const Input = ({ type, placeholder, value, onChange, label, error, className, inputMode, onFocus, onBlur }:InputProps)=>{

    const baseStyle = 'rounded-xl outline-none border-none py-4 px-3 bg-[#FFFFFF] bg-opacity-75 caret-[#F47560] text-[#3D2C2C]'
    const isNumber = type === 'number' || inputMode === 'numeric'
    return(
        <div className='flex flex-col gap-1'>
            {label && <label className='text-[#7A5555] font-bold'>{label}</label>}
            <input type={type} 
                   inputMode={inputMode ?? (isNumber ? 'numeric' : undefined)}
                   autoComplete={isNumber ? 'off' : undefined}
                   autoCorrect={isNumber ? 'off' : undefined}
                   autoCapitalize={isNumber ? 'off' : undefined}
                   spellCheck={isNumber ? false : undefined}
                   placeholder={placeholder} 
                   value={value} 
                   onChange={onChange} 
                   onFocus={onFocus}
                   onBlur={onBlur}
                   className={`${baseStyle} ${className}`} />
            {error && <span className='text-red-500 text-sm'>{error}</span>}
        </div>
    )
}




export default Input