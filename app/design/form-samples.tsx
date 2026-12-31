import { Checkbox } from '@/components/ui/checkbox'
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from '@/components/ui/field'
import { Input } from '@/components/ui/input'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Textarea } from '@/components/ui/textarea'

const CHOICES = [
  { value: 'first', label: 'First sample choice' },
  { value: 'second', label: 'Second sample choice' },
  { value: 'off', label: 'Choice that is off', disabled: true },
  { value: 'last', label: 'Last sample choice' },
]

function SampleSelect({
  id,
  ...props
}: {
  id: string
  disabled?: boolean
  'aria-invalid'?: boolean
  'aria-describedby'?: string
}) {
  const { disabled, ...trigger } = props
  return (
    <Select items={CHOICES} disabled={disabled}>
      <SelectTrigger id={id} className="w-full" {...trigger}>
        <SelectValue placeholder="Choose one" />
      </SelectTrigger>
      <SelectContent>
        <SelectGroup>
          {CHOICES.map((choice) => (
            <SelectItem key={choice.value} value={choice.value} disabled={choice.disabled}>
              {choice.label}
            </SelectItem>
          ))}
        </SelectGroup>
      </SelectContent>
    </Select>
  )
}

/** Text fields and lists: one column for each state. */
export function FieldSamples() {
  return (
    <div className="grid gap-10 md:grid-cols-3">
      <FieldSet>
        <FieldLegend>Normal</FieldLegend>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="text-normal">Text field</FieldLabel>
            <Input id="text-normal" placeholder="Sample text" aria-describedby="text-normal-hint" />
            <FieldDescription id="text-normal-hint">A hint sits below the field.</FieldDescription>
          </Field>
          <Field>
            <FieldLabel htmlFor="select-normal">List</FieldLabel>
            <SampleSelect id="select-normal" />
          </Field>
          <Field>
            <FieldLabel htmlFor="textarea-normal">Long text</FieldLabel>
            <Textarea id="textarea-normal" placeholder="Grows with what is typed" />
          </Field>
        </FieldGroup>
      </FieldSet>

      <FieldSet>
        <FieldLegend>With an error</FieldLegend>
        <FieldGroup>
          <Field data-invalid>
            <FieldLabel htmlFor="text-invalid">Text field</FieldLabel>
            <Input
              id="text-invalid"
              defaultValue="Sample"
              aria-invalid
              aria-describedby="text-invalid-error"
            />
            <FieldError id="text-invalid-error">Say what is wrong and how to fix it.</FieldError>
          </Field>
          <Field data-invalid>
            <FieldLabel htmlFor="select-invalid">List</FieldLabel>
            <SampleSelect id="select-invalid" aria-invalid aria-describedby="select-invalid-error" />
            <FieldError id="select-invalid-error">Choose one from the list.</FieldError>
          </Field>
          <Field data-invalid>
            <FieldLabel htmlFor="textarea-invalid">Long text</FieldLabel>
            <Textarea id="textarea-invalid" aria-invalid aria-describedby="textarea-invalid-error" />
            <FieldError id="textarea-invalid-error">Write a few words.</FieldError>
          </Field>
        </FieldGroup>
      </FieldSet>

      <FieldSet>
        <FieldLegend>Disabled</FieldLegend>
        <FieldGroup>
          <Field data-disabled="true">
            <FieldLabel htmlFor="text-disabled">Text field</FieldLabel>
            <Input id="text-disabled" defaultValue="Cannot be changed" disabled />
          </Field>
          <Field data-disabled="true">
            <FieldLabel htmlFor="select-disabled">List</FieldLabel>
            <SampleSelect id="select-disabled" disabled />
          </Field>
          <Field data-disabled="true">
            <FieldLabel htmlFor="textarea-disabled">Long text</FieldLabel>
            <Textarea id="textarea-disabled" defaultValue="Cannot be changed" disabled />
          </Field>
        </FieldGroup>
      </FieldSet>
    </div>
  )
}

/** Checkboxes, radio buttons and choice cards. */
export function ChoiceSamples() {
  return (
    <div className="grid gap-10 md:grid-cols-2 lg:grid-cols-4">
      <FieldSet>
        <FieldLegend>Checkboxes</FieldLegend>
        <Field orientation="horizontal">
          <Checkbox id="check-off" />
          <FieldLabel htmlFor="check-off">Not chosen</FieldLabel>
        </Field>
        <Field orientation="horizontal">
          <Checkbox id="check-on" defaultChecked />
          <FieldLabel htmlFor="check-on">Chosen</FieldLabel>
        </Field>
        <Field orientation="horizontal">
          <Checkbox id="check-some" indeterminate />
          <FieldLabel htmlFor="check-some">Some chosen</FieldLabel>
        </Field>
        <Field orientation="horizontal" data-disabled="true">
          <Checkbox id="check-disabled" disabled defaultChecked />
          <FieldLabel htmlFor="check-disabled">Chosen, disabled</FieldLabel>
        </Field>
        <Field orientation="horizontal" data-invalid>
          <Checkbox id="check-invalid" aria-invalid aria-describedby="check-invalid-error" />
          <FieldContent>
            <FieldLabel htmlFor="check-invalid">With an error</FieldLabel>
            <FieldError id="check-invalid-error">Tick this box to go on.</FieldError>
          </FieldContent>
        </Field>
      </FieldSet>

      <FieldSet>
        <FieldLegend id="radio-legend">Radio buttons</FieldLegend>
        <RadioGroup defaultValue="one" aria-labelledby="radio-legend">
          <Field orientation="horizontal">
            <RadioGroupItem id="radio-one" value="one" />
            <FieldLabel htmlFor="radio-one">First sample</FieldLabel>
          </Field>
          <Field orientation="horizontal">
            <RadioGroupItem id="radio-two" value="two" />
            <FieldLabel htmlFor="radio-two">Second sample</FieldLabel>
          </Field>
          <Field orientation="horizontal" data-disabled="true">
            <RadioGroupItem id="radio-off" value="off" disabled />
            <FieldLabel htmlFor="radio-off">Disabled</FieldLabel>
          </Field>
        </RadioGroup>
      </FieldSet>

      <FieldSet>
        <FieldLegend id="radio-invalid-legend">Radio buttons with an error</FieldLegend>
        <RadioGroup aria-labelledby="radio-invalid-legend" aria-describedby="radio-invalid-error">
          {['First', 'Second'].map((name) => (
            <Field key={name} orientation="horizontal" data-invalid>
              <RadioGroupItem id={`radio-invalid-${name}`} value={name} aria-invalid />
              <FieldLabel htmlFor={`radio-invalid-${name}`}>{name} sample</FieldLabel>
            </Field>
          ))}
        </RadioGroup>
        <FieldError id="radio-invalid-error">Choose one of the two.</FieldError>
      </FieldSet>

      <FieldSet>
        <FieldLegend id="card-legend">Choice cards</FieldLegend>
        <RadioGroup defaultValue="one" aria-labelledby="card-legend">
          {[
            { id: 'one', title: 'First sample' },
            { id: 'two', title: 'Second sample' },
          ].map((choice) => (
            <FieldLabel key={choice.id} htmlFor={`card-${choice.id}`}>
              <Field orientation="horizontal">
                <FieldContent>
                  <FieldTitle>{choice.title}</FieldTitle>
                  <FieldDescription>The whole card can be pressed.</FieldDescription>
                </FieldContent>
                <RadioGroupItem id={`card-${choice.id}`} value={choice.id} />
              </Field>
            </FieldLabel>
          ))}
        </RadioGroup>
      </FieldSet>
    </div>
  )
}
