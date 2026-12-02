import { parseConstraint } from '../lib/constraintInput/parseConstraint'

type ConstraintViewProps = {
  value: string
  placeholder?: string
  preview?: boolean
}

export default function ConstraintView({
  value,
  placeholder,
  preview = false,
}: ConstraintViewProps) {
  const { segments, error } = parseConstraint(value)

  return (
    <>
      <span className={value ? 'constraint-view-content' : 'constraint-view-placeholder'}>
        {value
          ? segments.map((segment, index) => {
              if (segment.type === 'math') {
                return (
                  <span
                    key={`${segment.type}-${index}`}
                    className="constraint-math"
                    dangerouslySetInnerHTML={{ __html: segment.html }}
                  />
                )
              }

              if (segment.type === 'math-error') {
                return (
                  <code key={`${segment.type}-${index}`} className="constraint-math-error">
                    {segment.value}
                  </code>
                )
              }

              return <span key={`${segment.type}-${index}`}>{segment.value}</span>
            })
          : placeholder}
      </span>
      {preview && error && (
        <span className="constraint-input-error" role="alert">
          {error}
        </span>
      )}
    </>
  )
}
