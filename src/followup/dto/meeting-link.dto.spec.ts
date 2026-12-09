import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { MeetingLink } from './meeting-link.decorator';

class Sample {
  @MeetingLink()
  meetingLink?: string;
}

const errorsFor = (meetingLink: unknown) =>
  validate(plainToInstance(Sample, { meetingLink }), {
    whitelist: true,
    forbidNonWhitelisted: true,
  });

describe('MeetingLink', () => {
  it('accepts http and https links', async () => {
    expect(await errorsFor('https://meet.google.com/abc-defg-hij')).toHaveLength(0);
    expect(await errorsFor('http://localhost:3000/room')).toHaveLength(0);
  });

  it('is optional, and an empty string removes the link', async () => {
    expect(await validate(plainToInstance(Sample, {}))).toHaveLength(0);
    expect(await errorsFor('')).toHaveLength(0);
    expect(await errorsFor('   ')).toHaveLength(0);
  });

  it('trims surrounding spaces', () => {
    expect(plainToInstance(Sample, { meetingLink: '  https://zoom.us/j/1  ' }).meetingLink).toBe(
      'https://zoom.us/j/1',
    );
  });

  it('rejects anything that is not a web link', async () => {
    expect(await errorsFor('call me at five')).toHaveLength(1);
    expect(await errorsFor('javascript:alert(1)')).toHaveLength(1);
    expect(await errorsFor('ftp://example.com/file')).toHaveLength(1);
    expect(await errorsFor('https://exa mple.com')).toHaveLength(1);
    expect(await errorsFor(42)).toHaveLength(1);
  });

  it('rejects a link longer than 2048 characters', async () => {
    expect(await errorsFor('https://example.com/' + 'a'.repeat(2048))).toHaveLength(1);
  });
});
