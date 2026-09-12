import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Avatar } from './Avatar.js';
import { Badge } from './Badge.js';
import { Card, CardTitle } from './Card.js';
import { EmptyState } from './EmptyState.js';
import { ErrorState } from './ErrorState.js';
import { Input } from './Input.js';
import { Skeleton } from './Skeleton.js';
import { Spinner } from './Spinner.js';
import { StatusDot } from './StatusDot.js';
import { Surface } from './Surface.js';

describe('UI basic component renders', () => {
  it('renders core primitives without crashing', () => {
    render(
      <Surface>
        <Card>
          <CardTitle>Kart</CardTitle>
          <Avatar name="Ayşe Yılmaz" />
          <Badge tone="brand">Önizleme</Badge>
          <StatusDot tone="success" label="Hazır" />
          <Input label="Arama" />
          <Skeleton data-testid="skeleton" />
          <Spinner label="Yükleniyor" />
          <EmptyState title="Boş" description="İçerik yok" />
          <ErrorState title="Hata" description="Geçici sorun" />
        </Card>
      </Surface>,
    );

    expect(screen.getByText('Kart')).toBeInTheDocument();
    expect(screen.getByText('Önizleme')).toBeInTheDocument();
    expect(screen.getByLabelText('Arama')).toBeInTheDocument();
    expect(screen.getByText('Boş')).toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveTextContent('Hata');
    expect(screen.getByTestId('skeleton')).toBeInTheDocument();
  });
});
