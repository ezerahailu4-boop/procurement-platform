import * as SlotPrimitive from '@radix-ui/react-slot'

export type SlotProps = React.ComponentPropsWithoutRef<typeof SlotPrimitive.Root>

const Slot = SlotPrimitive.Root

export { Slot, SlotPrimitive as SlotPrimitive }
