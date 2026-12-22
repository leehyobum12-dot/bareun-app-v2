// shared/ui/Button.jsx
export default function Button({ variant = 'primary', size, block, className = '', ...props }) {
  return (
    <button
      className={`btn btn-${variant} ${size ? `btn-${size}` : ''} ${block ? 'btn-block' : ''} ${className}`}
      {...props}
    />
  );
}