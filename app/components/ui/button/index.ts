import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'

export { default as Button } from './Button.vue'

export const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap rounded-full font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground hover:bg-primary/85',
        outline: 'border border-border text-foreground/80 hover:bg-foreground/10 hover:text-foreground',
        ghost: 'text-foreground/80 hover:bg-foreground/10 hover:text-foreground',
      },
      size: {
        // 44 px on touch screens, tighter with a mouse
        default: 'h-11 px-4 text-sm lg:h-9 lg:px-3.5 lg:text-xs',
        icon: 'size-11 lg:size-9',
      },
    },
    defaultVariants: { variant: 'default', size: 'default' },
  },
)

export type ButtonVariants = VariantProps<typeof buttonVariants>
